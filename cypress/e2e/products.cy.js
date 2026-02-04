describe('Product Management', () => {
  beforeEach(() => {
    cy.visit('cypress/fixtures/test-app.html#products');
  });

  it('should display product list', () => {
    cy.get('.product-item').should('have.length', 3);
  });

  it('should filter products by category', () => {
    cy.get('select[name="category"]').select('Electronics');
    cy.get('.product-item').should('be.visible');
  });

  it('should add product to cart', () => {
    cy.get('.product-item').first().find('.add-to-cart').click();
    cy.get('.cart-count').should('contain', '1');
  });

  it('should search for products', () => {
    cy.get('input[name="search"]').type('laptop');
    cy.get('.product-item').should('exist');
  });
});
