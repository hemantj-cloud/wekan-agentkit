import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { demoClientFor, finalizeIdea, ideaFor, rankedFor } from '@agentkit/domain';
import { IdeaLanding } from './Landing';
import { ideaMore } from './IdeaMore';
import { Dock } from './ui';
import { now, type PW } from '../screens/project/Project';

/** The project's Idea stage: the same idea page the agency signed up from, with More on this idea unlocked. */
export function ProjectIdea({ client, p, t, w, href, go, edit }: PW) {
  const navigate = useNavigate();
  const shown = ideaFor(t, client, client.contextFindings);
  const others = rankedFor(client).recommended.map(m => m.template.id).filter(id => id !== t.id).slice(0, 2);
  const compare = () => { const h = href('idea', 'idea'); navigate(h + (h.includes('?') ? '&' : '?') + 'compare'); };
  function confirm() {
    edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (pr) finalizeIdea(pr, now()); });
    go('discover', 'scope');
  }
  return <div className="lp-project">
    <IdeaLanding copy={shown.copy} by={shown.by} t={t} demo={demoClientFor(client)} clientName={client.name} caps={w.config.capabilities} moreIdeas={others.length}
      more={{ locked: false, content: ideaMore({ t, caps: w.config.capabilities, clientName: client.name, others, pick: compare }) }}/>
    <Dock><button className="btn-primary lg" onClick={confirm}>Continue <ArrowRight size={18}/></button></Dock>
  </div>;
}
