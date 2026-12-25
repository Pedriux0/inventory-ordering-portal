import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import '@fontsource-variable/instrument-sans'
import { useMotion, useScrollProgress } from './useScrollProgress'
import './Home.css'

// public home page, shown at "/" to anyone who is not signed in (signed in users get the dashboard).
// everything here is example data: this page never calls the api

const FULL_SHELF = 12;
const START_SHELVES = [
  { id: 'tape', name: 'Packing tape', stock: 12, reorderLevel: 4 },
  { id: 'mouse', name: 'Wireless mouse', stock: 7, reorderLevel: 5 },
  { id: 'labels', name: 'Shipping labels', stock: 10, reorderLevel: 3 },
];

// same rule as the real app: at or under the reorder level counts as low
function stockStatus({ stock, reorderLevel }) {
  if (stock === 0) return { text: 'Out of stock', tone: 'out' };
  if (stock <= reorderLevel) return { text: 'Low stock', tone: 'low' };
  return { text: 'In stock', tone: 'ok' };
}

// on or off for the whole page, set in Home
const Motion = createContext(true);

// scroll progress for each moving part (see useScrollProgress)
const leaving = (rect) => -rect.top / rect.height;
const arriving = (rect, height) => (height - rect.top) / (height * 0.75);
const crossing = (rect, height) => (height * 0.8 - rect.top) / (height * 0.5);
const stocking = (rect, height) => (height - rect.top) / (height * 0.3);
const filling = (rect, height) => (height - rect.top) / rect.height;
// the features section only stays pinned where there is room for it; Home.css uses the same query
const PINNED = '(min-width: 861px) and (min-height: 640px)';
const pinned = (rect, height) => (window.matchMedia(PINNED).matches ? -rect.top / (rect.height - height) : null);

// when the pressed button goes away, the keyboard moves on to the next button in the same group
function focusNext(group) {
  requestAnimationFrame(() => group.querySelector('button:enabled').focus({ preventScroll: true }));
}

function Brand() {
  return (
    <span className="home-brand">
      <img src="/favicon.svg" alt="" width="30" height="30" /> Inventory Portal
    </span>
  );
}

const SECTIONS = [
  { id: 'approvals', name: 'Approvals' },
  { id: 'features', name: 'Features' },
  { id: 'roles', name: 'Roles' },
];

// slides away while you read down the page, comes back as soon as you scroll up
function TopBar({ children }) {
  const [away, setAway] = useState(false);
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    let last = window.scrollY;
    function onScroll() {
      const now = window.scrollY;
      if (Math.abs(now - last) < 6) return;
      setAway(now > last && now > 120);
      last = now;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // the section that crosses the middle of the window is the current one
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        setCurrent((id) => {
          if (isIntersecting) return target.id;
          return id === target.id ? null : id;
        });
      });
    }, { rootMargin: '-50% 0px -50% 0px' });
    SECTIONS.forEach(({ id }) => observer.observe(document.getElementById(id)));
    return () => observer.disconnect();
  }, []);

  return (
    <header className={away ? 'home-top home-top-away' : 'home-top'}>
      <nav className="home-nav" aria-label="Main">
        <Brand />
        <div className="home-links">
          {SECTIONS.map(({ id, name }) => (
            <a key={id} href={`#${id}`} aria-current={current === id ? 'location' : undefined}>{name}</a>
          ))}
        </div>
        {children}
        <Link className="pill pill-white" to="/login">Sign in</Link>
      </nav>
    </header>
  );
}

function MotionSwitch({ motion, onToggle }) {
  return (
    <button type="button" className="motion-switch" aria-pressed={motion} onClick={onToggle}>
      Motion <span aria-hidden="true">{motion ? 'on' : 'off'}</span>
    </button>
  );
}

// the hero: a stockroom rack that behaves like the app does
function StockRack() {
  const [shelves, setShelves] = useState(START_SHELVES);
  const [news, setNews] = useState('');

  function shipOne(id) {
    const shelf = shelves.find((s) => s.id === id);
    if (shelf.stock === 0) return;
    const next = { ...shelf, stock: shelf.stock - 1 };
    setShelves(shelves.map((s) => (s.id === id ? next : s)));
    setNews(`${shelf.name}: ${next.stock} left, ${stockStatus(next).text.toLowerCase()}`);
  }

  function restock(id) {
    const shelf = shelves.find((s) => s.id === id);
    setShelves(shelves.map((s) => (s.id === id ? { ...s, stock: FULL_SHELF } : s)));
    setNews(`${shelf.name}: delivery recorded, ${FULL_SHELF} in stock`);
  }

  return (
    <div className="rack" id="shelf">
      {shelves.map((shelf) => {
        const status = stockStatus(shelf);
        return (
          <div className="shelf" key={shelf.id}>
            <div className="shelf-boxes" aria-hidden="true" onClick={() => shipOne(shelf.id)}>
              {Array.from({ length: FULL_SHELF }, (_, i) => (
                <span key={i} className={i < shelf.stock ? 'box' : 'box box-gone'} style={{ '--i': i }} />
              ))}
            </div>
            <div className="shelf-edge">
              <span className="shelf-name">{shelf.name}</span>
              <span className="shelf-count">{shelf.stock} left</span>
              <span className={`tag tag-${status.tone}`}>{status.text}</span>
              <span className="shelf-actions">
                {status.tone !== 'ok' && (
                  <button
                    type="button"
                    onClick={(e) => { restock(shelf.id); focusNext(e.currentTarget.parentElement); }}
                  >
                    Record delivery<span className="sr-only"> of {shelf.name}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={shelf.stock === 0}
                  onClick={(e) => {
                    shipOne(shelf.id);
                    if (shelf.stock === 1) focusNext(e.currentTarget.parentElement);
                  }}
                >
                  Ship one<span className="sr-only"> {shelf.name}</span>
                </button>
              </span>
            </div>
          </div>
        );
      })}
      <p className="sr-only" role="status">{news}</p>
    </div>
  );
}

// scrolling away from the hero sends the boxes down the aisle
function Hero() {
  const ref = useRef(null);
  useScrollProgress(ref, useContext(Motion), leaving);

  return (
    <section className="hero" ref={ref}>
      <div className="hero-text">
        <h1>Know what&rsquo;s on the shelf before you promise it.</h1>
        <p>Products, orders, suppliers and approvals in one portal. Go on, ship a box.</p>
      </div>
      <StockRack />
    </section>
  );
}

// the two tiles tell one story: the order on the slip takes 6 of the 10 on the shelf next to it
const MOUSE = { name: 'Wireless mouse', stock: 10, ordered: 6, reorderLevel: 5 };

// approve or decline an order, like the Orders page
function ApprovalDemo({ answer, onAnswer }) {
  const ref = useRef(null);
  useScrollProgress(ref, useContext(Motion), crossing);
  const left = MOUSE.stock - MOUSE.ordered;

  function choose(e, next) {
    onAnswer(next);
    focusNext(e.currentTarget.closest('.slip'));
  }

  return (
    <div className="slip-spot" ref={ref}>
      <div className="slip">
        <div className="slip-row"><strong>Order from Sam, Staff</strong><span>$184.00</span></div>
        <div className="slip-row"><span>{MOUSE.name}</span><span>{MOUSE.ordered}</span></div>
        <div className="slip-row"><span>Shipping labels</span><span>2</span></div>
        <div className="slip-foot" role="status">
          {answer === 'approved' && (
            <>
              <span className="tag tag-ok">Approved, stock updated</span>
              <span className="tag tag-low">{MOUSE.name}: {left} left, low stock</span>
            </>
          )}
          {answer === 'declined' && <span className="tag tag-out">Declined, stock unchanged</span>}
        </div>
        {answer ? (
          <button type="button" className="pill pill-quiet" onClick={(e) => choose(e, null)}>Start over</button>
        ) : (
          <div className="slip-buttons">
            <button type="button" className="pill pill-blue" onClick={(e) => choose(e, 'approved')}>Approve</button>
            <button type="button" className="pill pill-quiet" onClick={(e) => choose(e, 'declined')}>Decline</button>
          </div>
        )}
      </div>
    </div>
  );
}

// scrolling in fills the shelf. After that, only an approval takes stock away
function StockGauge({ answer }) {
  const ref = useRef(null);
  const [filled, setFilled] = useState(MOUSE.stock);
  useScrollProgress(ref, useContext(Motion), stocking, MOUSE.stock + 1, setFilled, MOUSE.stock);
  let stock = filled;
  if (answer) stock = answer === 'approved' ? MOUSE.stock - MOUSE.ordered : MOUSE.stock;
  const status = stockStatus({ stock, reorderLevel: MOUSE.reorderLevel });

  return (
    <div className="gauge" ref={ref} aria-hidden="true">
      <span className="gauge-name">{MOUSE.name}</span>
      {Array.from({ length: MOUSE.stock }, (_, i) => <i key={i} className={i < stock ? 'gauge-full' : ''} />)}
      <span className="gauge-line">Reorder at {MOUSE.reorderLevel}</span>
      <span className={`tag tag-${status.tone}`}>{stock} left, {status.text.toLowerCase()}</span>
    </div>
  );
}

function Tiles() {
  const [answer, setAnswer] = useState(null);

  return (
    <div className="tiles" id="approvals">
      <section className="tile">
        <h2>Nothing leaves without a yes</h2>
        <p>Staff send the order. A manager approves it, and only then does stock move.</p>
        <ApprovalDemo answer={answer} onAnswer={setAnswer} />
      </section>
      <section className="tile tile-blue">
        <h2>Spot low stock before you run out</h2>
        <p>Give each product a reorder level. The dashboard lists everything that has reached it.</p>
        <StockGauge answer={answer} />
      </section>
    </div>
  );
}

const TASKS = [
  {
    title: 'Keep one product list',
    text: 'Name, price, stock and reorder level live in one place. Search it, sort it, and everyone sees the same numbers.',
    screen: { heading: 'Products', rows: [['Packing tape', '12', 'ok', 'In stock'], ['Wireless mouse', '5', 'low', 'Low stock'], ['Shipping labels', '10', 'ok', 'In stock'], ['Desk lamp', '0', 'out', 'Out of stock']] },
  },
  {
    title: 'Record deliveries',
    text: 'When boxes arrive, enter how many. The stock count goes up straight away.',
    screen: { heading: 'Deliveries', rows: [['Wireless mouse', '+20', 'ok', 'Received'], ['Desk lamp', '+8', 'ok', 'Received'], ['Packing tape', '+24', 'ok', 'Received']] },
  },
  {
    title: 'Take orders',
    text: 'Add products to an order and stock goes down when it goes through. If there is not enough on the shelf, the order is stopped.',
    screen: { heading: 'New order', rows: [['Wireless mouse', '6', 'ok', '$150.00'], ['Shipping labels', '2', 'ok', '$34.00']], total: '$184.00' },
  },
  {
    title: 'Request more stock',
    text: 'Staff pick a product, a supplier and how many. A manager approves or declines the request.',
    screen: { heading: 'Purchase requests', rows: [['Desk lamp', '20', 'low', 'Pending'], ['Packing tape', '48', 'ok', 'Approved'], ['Wireless mouse', '90', 'out', 'Declined']] },
  },
];

function AppScreen({ screen, place, index }) {
  return (
    <div className={`screen screen-${place}`} style={{ '--i': index }}>
      <div className="screen-side"><i /><i /><i /><i /></div>
      <div className="screen-main">
        <strong className="screen-heading">{screen.heading}</strong>
        {screen.rows.map(([name, qty, tone, label]) => (
          <div className="screen-row" key={name}>
            <span>{name}</span><span>{qty}</span><span className={`tag tag-${tone}`}>{label}</span>
          </div>
        ))}
        {screen.total && <div className="screen-total"><span>Total</span><span>{screen.total}</span></div>}
      </div>
    </div>
  );
}

function placeOf(i, open) {
  if (i === open) return 'now';
  return i < open ? 'past' : 'next';
}

// on a big screen this section stays put while you scroll, and the four screens pile up like paperwork.
// anywhere else it is a normal accordion, on a phone with each screen under its own text
function TaskSection() {
  const ref = useRef(null);
  const motion = useContext(Motion);
  const [open, setOpen] = useState(0);
  useScrollProgress(ref, motion, pinned, TASKS.length, setOpen, 0);

  function show(button, i) {
    if (!motion || !window.matchMedia(PINNED).matches) {
      // closing a part higher up must not push the pressed button off the screen
      const before = button.getBoundingClientRect().top;
      setOpen(i);
      requestAnimationFrame(() => {
        window.scrollBy({ top: button.getBoundingClientRect().top - before, behavior: 'instant' });
        // then bring the whole opened part into view, if some of it is below the window
        button.closest('.fold').scrollIntoView({ block: 'nearest' });
      });
      return;
    }
    // pinned: go to the middle of that task's stretch, and the scroll opens it
    const section = ref.current;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (travel * (i + 0.5)) / TASKS.length });
  }

  return (
    <section className="tasks" id="features" ref={ref}>
      <div className="tasks-pin">
        <div className="tasks-text">
          <h2>The whole stockroom in one place</h2>
          {TASKS.map((task, i) => (
            <div className={open === i ? 'fold fold-open' : 'fold'} key={task.title} style={{ '--i': i }}>
              <h3>
                <button type="button" aria-expanded={open === i} aria-controls={`fold-${i}`} onClick={(e) => show(e.currentTarget, i)}>
                  {task.title} <span className="fold-mark" aria-hidden="true" />
                </button>
              </h3>
              <div className="fold-body" id={`fold-${i}`}>
                <div>
                  <p>{task.text}</p>
                  <div className="fold-screen" aria-hidden="true"><AppScreen screen={task.screen} place="now" /></div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* a drawing of the app: the text next to it says the same thing */}
        <div className="tasks-stage" aria-hidden="true">
          {TASKS.map((task, i) => <AppScreen key={task.title} index={i} screen={task.screen} place={placeOf(i, open)} />)}
        </div>
      </div>
    </section>
  );
}

const ROLES = [
  { name: 'Staff', does: ['Add products and record deliveries', 'Send orders for approval', 'Ask a manager to order more stock'] },
  { name: 'Manager', does: ['Approve requests, or decline them with a reason', 'Place orders directly', 'Manage suppliers'] },
  { name: 'Admin', does: ['Everything a manager can do', 'Create and disable accounts', 'Choose each person\u2019s role'] },
];

function RoleSection() {
  const [open, setOpen] = useState(0);
  const ref = useRef(null);
  useScrollProgress(ref, useContext(Motion), arriving);

  return (
    <section className="roles" id="roles">
      <h2>Everyone gets the right keys</h2>
      <p className="lead">Three roles decide who can do what.</p>
      <div className="role-row" ref={ref}>
        {ROLES.map((role, i) => (
          <div className={open === i ? `role role-${i} role-open` : `role role-${i}`} key={role.name}>
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`role-${i}`} onClick={() => setOpen(i)}>
                {role.name}
              </button>
            </h3>
            <ul id={`role-${i}`} hidden={open !== i}>
              {role.does.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

// the page ends where it began: a shelf, filling up as you reach it
function Closing() {
  const ref = useRef(null);
  useScrollProgress(ref, useContext(Motion), filling);

  return (
    <section className="closing" ref={ref}>
      <h2>Your shelves are waiting</h2>
      <Link className="pill pill-blue pill-big" to="/login">Sign in to the portal</Link>
      <div className="closing-shelf" aria-hidden="true">
        <div className="shelf-boxes">
          {Array.from({ length: FULL_SHELF }, (_, i) => <span key={i} className="box" style={{ '--i': i }} />)}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [motion, toggleMotion] = useMotion();

  return (
    <Motion.Provider value={motion}>
      <div className={motion ? 'home home-moving' : 'home'}>
        <TopBar><MotionSwitch motion={motion} onToggle={toggleMotion} /></TopBar>
        <main>
          <Hero />
          <Tiles />
          <TaskSection />
          <RoleSection />
          <Closing />
        </main>
        <footer className="home-foot">
          <Brand />
          <p>Built by <a href="https://juanpnaranjo.com">Juan Pablo Naranjo</a></p>
        </footer>
      </div>
    </Motion.Provider>
  );
}
