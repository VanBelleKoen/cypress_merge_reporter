describe('User Authentication', () => {
  beforeEach(() => {
    cy.visit('cypress/fixtures/test-app.html#login');
  });

  it('should display login form', () => {
    cy.get('input[name="email"]').should('exist');
    cy.get('input[name="password"]').should('exist');
  });

  it('should login with valid credentials', () => {
    cy.get('input[name="email"]').type('user@example.com');
    cy.get('input[name="password"]').type('password123');
    cy.get('form button[type="submit"]').click();
    cy.hash().should('eq', '#dashboard');
  });

  it('should show error with invalid credentials', () => {
    cy.get('input[name="email"]').type('wrong@example.com');
    cy.get('input[name="password"]').type('wrongpass');
    cy.get('form button[type="submit"]').click();
    cy.get('.error-message', { timeout: 1000 }).should('be.visible');
  });

  it('should fail on third step - multiple operations', () => {
    cy.visit('cypress/fixtures/test-app.html#products');
    cy.get('.product-item').should('have.length.gte', 1);
    cy.get('.nonexistent-element').should('exist');
  });

  it.skip('should remember user preferences', () => {
    // This test is skipped for demonstration
    cy.log('Skipped test example');
  });
});
