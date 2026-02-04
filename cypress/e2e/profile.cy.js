describe('User Profile', () => {
  beforeEach(() => {
    cy.visit('cypress/fixtures/test-app.html#profile');
  });

  it('should display user information', () => {
    cy.get('.profile-name', { timeout: 2000 }).should('exist');
    cy.get('.profile-email', { timeout: 2000 }).should('exist');
  });

  it('should update profile information', () => {
    cy.get('input[name="name"]', { timeout: 2000 }).clear().type('Jane Smith');
    cy.get('form').first().find('button[type="submit"]').click();
    cy.get('.success-message', { timeout: 1000 }).should('be.visible');
  });

  it('should show password change form', () => {
    cy.get('.change-password-link', { timeout: 2000 }).click();
    cy.get('#passwordForm', { timeout: 2000 }).should('be.visible');
  });
});
