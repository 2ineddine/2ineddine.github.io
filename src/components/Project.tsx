import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { trackEvent } from "../lib/tracking";
import ProjectCover from './ProjectCover';
import { PROJECTS, smoothScroll } from '../data/site';
import { PROJECT_CONTENT } from '../data/projects';
import '../assets/styles/Project.scss';

type Filter = 'all' | 'vision' | 'audio' | 'llm' | 'ml' | 'robotics' | 'game ai';

function Project({ language = 'en' }: { language?: 'en' | 'fr' }) {
    const [activeProject, setActiveProject] = useState<string | null>(null);
    const isFrench = language === 'fr';
    const lang = isFrench ? 'fr' : 'en';
    const [filter, setFilter] = useState<Filter>('all');

    // Only one project is open at a time. Switching closes the previous one instantly (no moment with two open)
    // and keeps the clicked card where it was on screen, so the page never jumps under the cursor.
    const [snap, setSnap] = useState<string | null>(null);
    const anchor = useRef<{ id: string; top: number } | null>(null);
    const openProject = (id: string | null) => {
        const prev = activeProject;
        const el = id ? document.getElementById(`project-${id}`) : null;
        anchor.current = id && el ? { id, top: el.getBoundingClientRect().top } : null;
        setSnap(prev && prev !== id && id ? prev : null);
        setActiveProject(id);
    };

    useLayoutEffect(() => {
        const a = anchor.current;
        anchor.current = null;
        if (!a) return;
        const el = document.getElementById(`project-${a.id}`);
        if (!el) return;
        const shift = el.getBoundingClientRect().top - a.top;
        if (Math.abs(shift) > 1) {
            const html = document.documentElement, prev = html.style.scrollBehavior;
            html.style.scrollBehavior = 'auto';
            window.scrollBy(0, shift);
            html.style.scrollBehavior = prev;
        }
        // Once it has opened, bring the description into view if it ends below the screen (without hiding the card top).
        const t = window.setTimeout(() => {
            const r = el.getBoundingClientRect();
            const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
            const overflow = r.bottom - window.innerHeight + 24;
            if (overflow > 0 && r.top > pad) {
                const by = Math.min(overflow, r.top - pad - 12);
                const from = window.scrollY;
                smoothScroll(() => from + by);
            }
        }, 360);
        return () => window.clearTimeout(t);
    }, [activeProject]);

    useEffect(() => {
        if (!snap) return;
        const r = requestAnimationFrame(() => requestAnimationFrame(() => setSnap(null)));
        return () => cancelAnimationFrame(r);
    }, [snap]);

    // All closed cards share one height (the tallest closed card), held as a minimum height. Opening a card
    // then only grows that card: its neighbours never shrink or stretch. Re-measured on resize, language and filter.
    const grid = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const g = grid.current;
        if (!g) return;
        let frame = 0;
        const measure = () => {
            const shells = Array.from(g.querySelectorAll<HTMLElement>('.project:not(.is-open) .project-featured-shell'));
            g.style.removeProperty('--pj-h');
            let h = 0;
            shells.forEach((el) => { if (el.offsetParent) h = Math.max(h, el.getBoundingClientRect().height); });
            if (h) g.style.setProperty('--pj-h', `${Math.ceil(h)}px`);
        };
        measure();
        const onResize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
        window.addEventListener('resize', onResize);
        document.fonts?.ready.then(onResize);
        return () => { window.removeEventListener('resize', onResize); cancelAnimationFrame(frame); };
    }, [lang, filter]);

    // Escape closes the open project.
    useEffect(() => {
        if (!activeProject) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setActiveProject(null); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [activeProject]);

    // Other sections (e.g. the tech ticker) can open a specific project.
    useEffect(() => {
        const onFocus = (e: Event) => {
            const id = (e as CustomEvent<{ id: string }>).detail?.id;
            if (!id) return;
            setFilter('all');
            setActiveProject(id);
            setTimeout(() => {
                const el = document.getElementById(`project-${id}`);
                if (el) smoothScroll(() => el.getBoundingClientRect().top + window.scrollY - (window.innerHeight - el.offsetHeight) / 2);
            }, 60);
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
        <div className="projects-grid" data-filter={filter} ref={grid}>
            {PROJECTS.map(({ id, cat }) => {
                const p = PROJECT_CONTENT[id];
                const isOpen = activeProject === id;
                const toggle = () => openProject(isOpen ? null : id);
                const detailsId = `${id}-details`;
                return (
                    <article key={id} id={`project-${id}`} data-cat={cat.toLowerCase()} className={`project project-featured${isOpen ? " is-open" : ""}${snap === id ? " pj-snap" : ""}`}>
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
                              <div className="project-details-inner">
                                <p>{p.text[lang]}</p>
                                {p.links.length > 0 && (
                                    <div className="project-actions">
                                        {p.links.map((l) => (
                                            <a key={l.href} className="project-action" href={l.href} target="_blank" rel="noreferrer">
                                                {l.label[lang]}
                                            </a>
                                        ))}
                                    </div>
                                )}
                              </div>
                            </div>

                            <div className="project-foot">
                                <ul className="project-stack" aria-label={isFrench ? 'Technologies' : 'Stack'}>
                                    {p.stack.map((s) => <li key={s}>{s}</li>)}
                                </ul>
                                <button type="button" className="project-more" onClick={toggle} aria-expanded={isOpen} aria-controls={detailsId}>
                                    {/* Both labels share one cell, so the button keeps the width of the longer one and nothing beside it reflows. */}
                                    <span aria-hidden={isOpen}>{isFrench ? 'Lire la suite' : 'Read more'}</span>
                                    <span aria-hidden={!isOpen}>{isFrench ? 'Fermer' : 'Close'}</span>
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
