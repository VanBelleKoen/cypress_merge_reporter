describe('Navigation and UI', () => {
  it('should load homepage', () => {
    cy.visit('cypress/fixtures/test-app.html');
    cy.get('h1').should('exist');
  });

  it('should navigate to products', () => {
    cy.visit('cypress/fixtures/test-app.html');
    cy.get('nav a[href="#products"]').click();
    cy.hash().should('eq', '#products');
  });

  it('should show footer', () => {
    cy.visit('cypress/fixtures/test-app.html');
    cy.get('footer').should('exist');
  });
});
