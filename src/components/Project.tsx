import React, { useEffect, useState } from "react";
import { trackEvent } from "../lib/tracking";
import ProjectCover from './ProjectCover';
import { PROJECTS } from '../data/site';
import { PROJECT_CONTENT } from '../data/projects';
import '../assets/styles/Project.scss';

type Filter = 'all' | 'vision' | 'audio' | 'llm' | 'ml' | 'robotics' | 'game ai';

function Project({ language = 'en' }: { language?: 'en' | 'fr' }) {
    const [activeProject, setActiveProject] = useState<string | null>(null);
    const isFrench = language === 'fr';
    const lang = isFrench ? 'fr' : 'en';
    const [filter, setFilter] = useState<Filter>('all');

    // Other sections (e.g. the tech ticker) can open a specific project.
    useEffect(() => {
        const onFocus = (e: Event) => {
            const id = (e as CustomEvent<{ id: string }>).detail?.id;
            if (!id) return;
            setFilter('all');
            setActiveProject(id);
            setTimeout(() => document.getElementById(`project-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
        };
        window.addEventListener('project-focus', onFocus);
        return () => window.removeEventListener('project-focus', onFocus);
    }, []);

    const filters: [Filter, string][] = [
        ['all', isFrench ? 'Tous' : 'All'],
        ['ml', 'ML'],
        ['vision', 'Vision'],
        ['audio', 'Audio'],
        ['llm', 'LLM'],
        ['robotics', isFrench ? 'Robotique' : 'Robotics'],
        ['game ai', isFrench ? 'IA de jeu' : 'Game AI'],
    ];

    return(
    <div className="projects-container">
        <h1>{isFrench ? 'Projets' : 'Projects'}</h1>
        <div className="pj-filters" role="tablist" aria-label={isFrench ? 'Filtrer les projets' : 'Filter projects'}>
            {filters.map(([key, label]) => (
                <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'on' : ''} onClick={() => { setFilter(key); trackEvent('filter', `projects: ${key}`); }}>
                    {label}
                </button>
            ))}
        </div>
        <div className="projects-grid" data-filter={filter}>
            {PROJECTS.map(({ id, cat }) => {
                const p = PROJECT_CONTENT[id];
                const isOpen = activeProject === id;
                const toggle = () => setActiveProject(isOpen ? null : id);
                const detailsId = `${id}-details`;
                return (
                    <article key={id} id={`project-${id}`} data-cat={cat.toLowerCase()} className={`project project-featured ${isOpen ? "is-open" : ""}`}>
                        <div className="project-featured-shell">
                            <figure className="project-fig">
                                <button type="button" className="project-image-button" onClick={toggle} aria-expanded={isOpen} aria-controls={detailsId}>
                                    <ProjectCover id={id} alt={p.alt[lang]} />
                                </button>
                                <figcaption>{p.alt[lang]}.</figcaption>
                            </figure>

                            <button type="button" className="project-featured-title-button" onClick={toggle} aria-expanded={isOpen} aria-controls={detailsId}>
                                <h2 className="project-featured-title">{p.title[lang]}</h2>
                            </button>
                            <p className="project-meta">
                                <span className="project-cat">{cat}</span>
                                {p.metric && (
                                    <span className="project-result">
                                        <b>{p.metric.value[lang]}</b> {p.metric.label[lang]}
                                    </span>
                                )}
                            </p>

                            <div className="project-details" id={detailsId}>
                                <p>{p.text[lang]}</p>
                                {p.links.length > 0 && (
                                    <div className="project-actions">
                                        {p.links.map((l) => (
                                            <a key={l.href} className="project-action" href={l.href} target="_blank" rel="noreferrer">
                                                {l.label[lang]} ↗︎
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="project-foot">
                                <ul className="project-stack" aria-label={isFrench ? 'Technologies' : 'Stack'}>
                                    {p.stack.map((s) => <li key={s}>{s}</li>)}
                                </ul>
                                <button type="button" className="project-more" onClick={toggle} aria-expanded={isOpen} aria-controls={detailsId}>
                                    {isOpen ? (isFrench ? 'Fermer' : 'Close') : (isFrench ? 'Lire la suite' : 'Read more')}
                                </button>
                            </div>
                        </div>
                    </article>
                );
            })}
        </div>
    </div>
    );
}

export default Project;
