import { Link } from 'react-router-dom';
import { published } from '@agentkit/domain';
import { PRODUCT_NAME } from '../../brand';

/** v34 Help (M39), with this product's facts: data on the server, simulated connections and deploys, illustrative rates (D23). */
export function Help() {
  return <section className="page narrow help">
    <h1>Help & support</h1>
    <p className="lede">Every project moves through four stages. Each page has one job and one main button, bottom right.</p>
    <ol className="help-stages">
      <li><strong>Discovery</strong><span>Confirm the client, answer only the questions that matter, check what we understood, choose the solution and agree its scope.</span></li>
      <li><strong>Proposal</strong><span>Price it, generate the proposal’s four assets, share them yourself and record the client’s decision.</span></li>
      <li><strong>Implementation</strong><span>Get access, build, test, review, deploy and verify. Production waits for the client’s approval and a reviewed build.</span></li>
      <li><strong>Operations</strong><span>Health, usage, versions, incidents and billing for what’s running. Changes go through Update solution.</span></li>
    </ol>
    <h2 className="section-title">What the labels mean</h2>
    <dl className="facts">
      <div><dt>Illustrative</dt><dd>A reasonable starting figure, not a quote. Hosting and AI usage rates are {PRODUCT_NAME}’s, illustrative until its prices are published (checked {published.checked}).</dd></div>
      <div><dt>Your figure</dt><dd>A number you entered; it replaces the illustrative one.</dd></div>
      <div><dt>Estimate</dt><dd>Worked out from your inputs; real usage will differ.</dd></div>
      <div><dt>Pending</dt><dd>Needs a quote or a decision before it’s priced.</dd></div>
      <div><dt>Simulated</dt><dd>Client connections, deployments and usage are simulated until live hosting is connected. Nothing reaches a client’s real systems.</dd></div>
    </dl>
    <h2 className="section-title">Get help</h2>
    <p className="muted">Nothing is sent from this app: you share proposals and demo links yourself. Your workspace is visible only to your Google account.</p>
    <div className="actions"><Link className="btn-ghost" to="/projects/new">Start a project</Link><Link className="btn-link" to="/templates">Browse the templates</Link></div>
  </section>;
}
