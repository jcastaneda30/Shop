import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Image } from '@/services/apiTypes';
import { ProductGallery } from './ProductGallery';

function images(count: number): Image[] {
  return Array.from({ length: count }, (_, position) => ({
    url: `https://images.example.net/p/${position}.webp`,
    altText: `View ${position + 1}`,
    width: 800,
    height: 800,
    position,
  }));
}

function renderedImageUrls() {
  return screen.queryAllByRole('img', { hidden: true }).map((image) => image.getAttribute('src'));
}

describe('ProductGallery', () => {
  it('renders only the main and second images at first', () => {
    render(<ProductGallery images={images(6)} productName="Headphones" />);

    expect(renderedImageUrls()).toEqual([
      'https://images.example.net/p/0.webp',
      'https://images.example.net/p/1.webp',
    ]);
  });

  it('gives the main image a high fetch priority and the others async decoding', () => {
    render(<ProductGallery images={images(3)} productName="Headphones" />);

    const [main, second] = screen.getAllByRole('img', { hidden: true });
    expect(main).toHaveAttribute('fetchpriority', 'high');
    expect(main).toHaveAttribute('width', '800');
    expect(main).toHaveAttribute('height', '800');
    expect(main).toHaveAttribute('alt', 'View 1');
    expect(second).toHaveAttribute('decoding', 'async');
    expect(second).not.toHaveAttribute('fetchpriority');
  });

  it('loads one more image after next', async () => {
    render(<ProductGallery images={images(6)} productName="Headphones" />);

    await userEvent.click(screen.getByRole('button', { name: 'Next image' }));

    expect(renderedImageUrls()).toHaveLength(3);
  });

  it('jumping with dot 5 renders images 5 and 6', async () => {
    render(<ProductGallery images={images(6)} productName="Headphones" />);

    await userEvent.click(screen.getByRole('button', { name: 'Image 5 of 6' }));

    // The images in between are skipped: only what was seen and the next one download.
    expect(renderedImageUrls()).toEqual([
      'https://images.example.net/p/0.webp',
      'https://images.example.net/p/1.webp',
      'https://images.example.net/p/4.webp',
      'https://images.example.net/p/5.webp',
    ]);
    expect(screen.getByRole('button', { name: 'Image 5 of 6' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Image 1 of 6' })).not.toHaveAttribute('aria-current');
  });

  it('moves with the arrow keys when it has focus', async () => {
    render(<ProductGallery images={images(3)} productName="Headphones" />);
    const gallery = screen.getByRole('region', { name: 'Headphones images' });

    gallery.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Image 2 of 3' })).toHaveAttribute('aria-current', 'true');

    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Image 1 of 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('disables the arrows at the ends', async () => {
    render(<ProductGallery images={images(2)} productName="Headphones" />);

    expect(screen.getByRole('button', { name: 'Previous image' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(screen.getByRole('button', { name: 'Next image' })).toBeDisabled();
  });

  it('moves with a swipe longer than the threshold', () => {
    render(<ProductGallery images={images(3)} productName="Headphones" />);
    const gallery = screen.getByRole('region', { name: 'Headphones images' });

    fireEvent.pointerDown(gallery, { clientX: 300 });
    fireEvent.pointerUp(gallery, { clientX: 200 });
    expect(screen.getByRole('button', { name: 'Image 2 of 3' })).toHaveAttribute('aria-current', 'true');

    fireEvent.pointerDown(gallery, { clientX: 100 });
    fireEvent.pointerUp(gallery, { clientX: 200 });
    expect(screen.getByRole('button', { name: 'Image 1 of 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('ignores a short swipe', () => {
    render(<ProductGallery images={images(3)} productName="Headphones" />);
    const gallery = screen.getByRole('region', { name: 'Headphones images' });

    fireEvent.pointerDown(gallery, { clientX: 300 });
    fireEvent.pointerUp(gallery, { clientX: 270 });

    expect(screen.getByRole('button', { name: 'Image 1 of 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('shows no controls for a single image', () => {
    render(<ProductGallery images={images(1)} productName="Headphones" />);

    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a placeholder when there are no images', () => {
    render(<ProductGallery images={[]} productName="Headphones" />);

    expect(screen.getByRole('img', { name: 'No image available' })).toBeInTheDocument();
  });
});
