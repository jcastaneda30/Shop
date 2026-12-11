// Used only by Jest. Vite builds the app with its own pipeline.

// react-router ships ES modules only and reads `import.meta.hot` (Vite HMR in framework
// mode, unused by this SPA). Jest runs CommonJS, where `import.meta` is a syntax error,
// so it becomes an empty object here.
function replaceImportMeta({ types }) {
  return {
    visitor: {
      MetaProperty(path) {
        if (path.node.meta.name === 'import' && path.node.property.name === 'meta') {
          path.replaceWith(types.objectExpression([]));
        }
      },
    },
  };
}

module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
    '@babel/preset-typescript',
  ],
  plugins: [
    // react-router also keeps dynamic import() calls, which Jest cannot run in CommonJS.
    '@babel/plugin-transform-dynamic-import',
    replaceImportMeta,
  ],
};
