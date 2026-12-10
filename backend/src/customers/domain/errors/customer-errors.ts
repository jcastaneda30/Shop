export type InvalidCustomer = {
  code: 'INVALID_CUSTOMER';
  field: 'fullName' | 'email' | 'phone';
};
export type CustomerNotFound = {
  code: 'CUSTOMER_NOT_FOUND';
  customerId: string;
};
