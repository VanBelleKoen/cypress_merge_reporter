describe('Checkout Process', () => {
  beforeEach(() => {
    cy.visit('cypress/fixtures/test-app.html#products');
    cy.get('.product-item').first().find('.add-to-cart').click();
    cy.get('.cart-icon').click();
  });

  it('should navigate to checkout', () => {
    cy.get('.checkout-button').should('exist').click();
    cy.hash().should('eq', '#checkout');
  });

  it('should complete order with valid information', () => {
    cy.get('.checkout-button').click();
    cy.get('input[name="name"]').type('John Doe');
    cy.get('input[name="address"]').type('123 Main St');
    cy.get('input[name="city"]').type('New York');
    cy.get('input[name="zipcode"]').type('10001');
    cy.get('form button[type="submit"]').click();
    cy.get('.success-message').should('be.visible');
  });
});
