// public home page: what anyone sees at "/" before signing in (signed in, "/" is the dashboard)
// the page never calls the api, so these tests also run without the api and the database
// (the only test that needs answers from the api, the last one, uses made-up ones)
describe('public home page', () => {
  beforeEach(() => {
    cy.intercept('/api/**').as('api');
    cy.visit('/');
  });

  // one shelf of the example stockroom: the closest box around its "Ship one" button that also
  // has the stock count in it
  const shelf = (name) =>
    cy.contains('button', `Ship one ${name}`).parents().filter(':contains(" left")').first();

  it('FE-18 signed out, "/" shows the home page and asks the api for nothing', () => {
    cy.location('pathname').should('eq', '/');
    cy.get('h1').should('have.length', 1).and('contain', 'on the shelf');
    cy.contains('h1', 'Dashboard').should('not.exist');
    cy.contains('button', 'Sign Out').should('not.exist');
    cy.get('@api.all').should('have.length', 0);
  });

  it('FE-18 an unknown address goes to the home page, a protected page still asks for the login', () => {
    cy.visit('/this-page-does-not-exist');
    cy.location('pathname').should('eq', '/');
    cy.get('h1').should('contain', 'on the shelf');
    cy.visit('/products');
    cy.location('pathname').should('eq', '/login');
  });

  it('FE-18 both Sign in links open the login page, and Back returns to the home page', () => {
    cy.get('nav').contains('a', 'Sign in').click();
    cy.location('pathname').should('eq', '/login');
    cy.contains('h1', 'Sign in');
    cy.go('back');
    cy.get('h1').should('contain', 'on the shelf');
    cy.get('main').contains('a', 'Sign in').scrollIntoView().click();
    cy.location('pathname').should('eq', '/login');
  });

  it('FE-19 shipping boxes: in stock, then low at the reorder level, then out of stock', () => {
    const shipOne = () => cy.contains('button', 'Ship one Wireless mouse').click();
    cy.contains('button', 'Ship one Wireless mouse').scrollIntoView();
    shelf('Wireless mouse').should('contain', '7 left').and('contain', 'In stock');
    shipOne();
    shelf('Wireless mouse').should('contain', '6 left').and('contain', 'In stock');
    shipOne(); // 5 is the reorder level: at the level already counts as low, like in the app
    shelf('Wireless mouse').should('contain', '5 left').and('contain', 'Low stock');
    for (let left = 4; left >= 0; left -= 1) {
      shipOne();
      shelf('Wireless mouse').should('contain', `${left} left`);
    }
    shelf('Wireless mouse').should('contain', 'Out of stock');
    cy.contains('button', 'Ship one Wireless mouse').should('be.disabled');
    cy.contains('[role=status]', 'Wireless mouse: 0 left, out of stock'); // for screen readers
    shelf('Packing tape').should('contain', '12 left'); // the other shelves did not change
  });

  it('FE-19 recording a delivery fills the shelf again', () => {
    cy.contains('button', 'Record delivery of Wireless mouse').should('not.exist');
    cy.contains('button', 'Ship one Wireless mouse').scrollIntoView().click();
    cy.contains('button', 'Ship one Wireless mouse').click();
    cy.contains('button', 'Record delivery of Wireless mouse').click();
    shelf('Wireless mouse').should('contain', '12 left').and('contain', 'In stock');
    cy.contains('[role=status]', 'Wireless mouse: delivery recorded, 12 in stock');
    cy.contains('button', 'Record delivery of Wireless mouse').should('not.exist');
  });

  it('FE-20 the approval example can be approved, started over and declined', () => {
    cy.contains('button', /^Approve$/).scrollIntoView().click();
    cy.contains('[role=status]', 'Approved, stock updated');
    cy.contains('button', /^Decline$/).should('not.exist');
    cy.contains('button', 'Start over').click();
    cy.contains('[role=status]', 'Approved').should('not.exist');
    cy.contains('button', /^Decline$/).click();
    cy.contains('[role=status]', 'Declined, stock unchanged');
  });

  it('FE-20 only an approval takes stock off the shelf, and the keyboard keeps its place', () => {
    const gauge = () => cy.contains('Reorder at 5').parent();
    cy.contains('button', /^Approve$/).scrollIntoView().click();
    cy.contains('[role=status]', 'Wireless mouse: 4 left, low stock');
    gauge().should('contain', '4 left, low stock');
    cy.focused().should('contain', 'Start over').click();
    cy.focused().should('contain', 'Approve');
    cy.contains('button', /^Decline$/).click();
    gauge().should('contain', '10 left, in stock');
  });

  it('FE-20 motion can be switched on and off, and the choice is kept', () => {
    cy.contains('button', 'Motion').invoke('attr', 'aria-pressed').then((before) => {
      const after = before === 'true' ? 'false' : 'true';
      cy.contains('button', 'Motion').click().should('have.attr', 'aria-pressed', after);
      cy.reload();
      cy.contains('button', 'Motion').should('have.attr', 'aria-pressed', after);
    });
  });

  // clicks a button that opens a section and checks the text it controls is the one shown
  // (no scrolling after the click: with motion on, the scroll position decides which feature is open)
  const opens = (button, text) => {
    cy.contains('h3 button', button).scrollIntoView().click();
    cy.contains('h3 button', button)
      .should('have.attr', 'aria-expanded', 'true')
      .invoke('attr', 'aria-controls')
      .then((id) => cy.get(`#${id}`).should('be.visible').and('contain', text));
  };

  it('FE-20 the feature list opens one part at a time', () => {
    opens('Record deliveries', 'stock count goes up');
    cy.contains('h3 button', 'Keep one product list').should('have.attr', 'aria-expanded', 'false');
    opens('Take orders', 'not enough on the shelf');
    cy.contains('h3 button', 'Record deliveries').should('have.attr', 'aria-expanded', 'false');
    opens('Keep one product list', 'reorder level');
  });

  it('FE-20 each role shows what it can do', () => {
    opens('Manager', 'Place orders directly');
    cy.contains('h3 button', 'Staff').should('have.attr', 'aria-expanded', 'false');
    opens('Admin', 'Create and disable accounts');
    cy.contains('h3 button', 'Manager').should('have.attr', 'aria-expanded', 'false');
    opens('Staff', 'Send orders for approval');
  });

  // 305 = a 320px screen where the scrollbar takes 15px, as on Windows and Linux
  [[1280, 800], [375, 667], [360, 640], [320, 568], [305, 568]].forEach(([width, height]) => {
    it(`FE-21 at ${width}px wide nothing sticks out sideways`, () => {
      cy.viewport(width, height);
      cy.contains('main a', 'Sign in').scrollIntoView();
      cy.window().then((win) => {
        // the page really cannot be moved sideways, and the text and buttons fit on the screen
        win.scrollTo({ left: 500, behavior: 'instant' });
        expect(win.scrollX, 'sideways scroll').to.eq(0);
        const doc = win.document.documentElement;
        expect(doc.scrollWidth - doc.clientWidth, 'content wider than the screen').to.be.at.most(1);
        const cut = [...doc.querySelectorAll('h1, h2, h3 button, main p, a[href], button')]
          .filter((el) => el.offsetParent !== null && !el.closest('.sr-only'))
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && win.getComputedStyle(el).display !== 'inline')
          .map((el) => el.textContent.trim().slice(0, 40));
        expect(cut, 'text that does not fit').to.deep.equal([]);
        const outside = [...doc.querySelectorAll('a[href], button')]
          .filter((el) => el.offsetParent !== null && !el.closest('.sr-only'))
          .filter((el) => {
            const { left, right } = el.getBoundingClientRect();
            return left < -1 || right > doc.clientWidth + 1;
          })
          .map((el) => el.textContent.trim().slice(0, 40));
        expect(outside, 'buttons and links cut off at the side').to.deep.equal([]);
      });
    });
  });

  it('A11Y-01 the home page passes axe-core, on a desktop and on a phone', () => {
    cy.contains('main a', 'Sign in').scrollIntoView();
    cy.checkPage('home');
    cy.contains('button', /^Approve$/).scrollIntoView().click();
    opens('Manager', 'Place orders directly');
    cy.checkPage('home, after using it');
    cy.viewport(375, 667);
    cy.checkPage('home on a phone');
  });

  it('an expired login on the dashboard goes to the login page, not to the home page', () => {
    cy.intercept('/api/**', { statusCode: 401, body: { error: 'Invalid or expired token' } });
    cy.window().then((win) => {
      win.sessionStorage.setItem('portal_token', 'expired');
      win.sessionStorage.setItem('portal_user', JSON.stringify({ userId: 1, fullName: 'Test User', role: 'Staff' }));
    });
    cy.visit('/');
    cy.contains('h1', 'Sign in');
    cy.location('pathname').should('eq', '/login');
  });
});
