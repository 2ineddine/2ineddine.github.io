import React, { useCallback, useEffect, useState } from "react";
import Main from "./components/Main";
import Navigation from "./components/Navigation";
import Footer from "./components/Footer";
import LazySection from "./components/LazySection";
import ConsentBanner from "./components/ConsentBanner";
import { initTracking } from "./lib/tracking";
import { initSmoothWheel } from "./lib/smoothWheel";
import { goTo } from "./data/site";
import { mountRemainingWhenIdle } from "./lazy/registry";
// Component stylesheets are imported here (not only from inside the lazy chunks) so they stay in the MAIN css file, ahead of theme.scss.
// That keeps the cascade identical to before and means no section's styles can arrive after its markup.
import './assets/styles/NeuralGraph.scss';
import './assets/styles/Expertise.scss';
import './assets/styles/Journey.scss';
import './assets/styles/Languages.scss';
import './assets/styles/Project.scss';
import './assets/styles/Certifications.scss';
import './assets/styles/Contact.scss';
import './assets/styles/GithubActivity.scss';
import './index.scss';
import './assets/styles/theme.scss'; // keep last so it overrides component styles
import './assets/styles/polish.scss';
import './assets/styles/mobile.scss';
import './assets/styles/paper.scss'; // base skin: flat layout, figures, lists
import './assets/styles/grove.scss'; // look: forest green on warm white, DM Sans + DM Serif italic accents, soft rounded cards

// Everything below the fold is code-split. `webpackPrefetch` fetches each chunk at idle priority after the page has loaded,
// so by the time a section scrolls into view its code is already in the cache (and it never competes with the first paint).
const loadProject = () => import(/* webpackPrefetch: true */ "./components/Project");
const loadActivity = () => import(/* webpackPrefetch: true */ "./components/GithubActivity");
const loadExpertise = () => import(/* webpackPrefetch: true */ "./components/Expertise");
const loadTimeline = () => import(/* webpackPrefetch: true */ "./components/Timeline");
const loadLanguages = () => import(/* webpackPrefetch: true */ "./components/Languages");
const loadCertifications = () => import(/* webpackPrefetch: true */ "./components/Certifications");
const loadProgramming = () => import(/* webpackPrefetch: true */ "./components/ProgrammingLanguages");
// The contact form is the only section that needs MUI (~50 kB): load it strictly on demand — when the visitor gets near it or jumps to it.
const loadContact = () => import("./components/Contact");

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

function App() {
    // Paper (light) by default on every visit: a switch to dark only lasts for the current visit (sessionStorage)
    const [mode, setMode] = useState<string>(() => {
        try { return sessionStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
    });
    const [language, setLanguage] = useState<'en' | 'fr'>(() => {
        const saved = read('lang');
        if (saved === 'fr' || saved === 'en') return saved;
        return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
    });
    // Clean up the temporary palette-lab preference from earlier testing.
    // (also forget the theme once saved for good, so returning visitors open on the default again)
    useEffect(() => { try { localStorage.removeItem('palette'); localStorage.removeItem('theme'); } catch { /* ignore */ } }, []);

    useEffect(() => {
        try { sessionStorage.setItem('theme', mode); } catch { /* private mode */ }
        document.documentElement.dataset.theme = mode;
        document.body.style.background = mode === 'dark' ? '#16211b' : '#f7f7ef';
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#16211b' : '#f7f7ef');
    }, [mode]);
    useEffect(() => { write('lang', language); document.documentElement.lang = language; }, [language]);

    const toggleMode = useCallback(() => setMode((m) => (m === 'dark' ? 'light' : 'dark')), []);

    useEffect(() => { window.scrollTo({top: 0, left: 0, behavior: 'smooth'}); }, []);
    useEffect(() => mountRemainingWhenIdle(6000), []);
    useEffect(() => initTracking(), []);
    useEffect(() => initSmoothWheel(), []);

    return (
    <div className={`main-container ${mode === 'dark' ? 'dark-mode' : 'light-mode'}`}>
        <a className="skip-link" href="#projects" onClick={(e) => { e.preventDefault(); goTo('projects'); }}>
            {language === 'fr' ? 'Aller au contenu' : 'Skip to content'}
        </a>
        <Navigation
          parentToChild={{mode}}
          modeChange={toggleMode}
          language={language}
          onLanguageChange={setLanguage}
        />
        <main>
            <Main language={language} />
            <LazySection id="projects" loader={loadProject} language={language} minHeight={4139} minHeightMobile={819} />
            <LazySection id="activity" loader={loadActivity} language={language} minHeight={786} minHeightMobile={859} />
            <LazySection id="expertise" loader={loadExpertise} language={language} minHeight={839} minHeightMobile={1280} />
            <LazySection id="history" loader={loadTimeline} language={language} minHeight={974} minHeightMobile={1212} />
            <LazySection id="languages" loader={loadLanguages} language={language} minHeight={277} minHeightMobile={211} />
            <LazySection id="certifications" loader={loadCertifications} language={language} minHeight={1133} minHeightMobile={1811} />
            <LazySection id="programming-languages" loader={loadProgramming} language={language} minHeight={747} minHeightMobile={1146} />
            <LazySection id="contact" loader={loadContact} language={language} minHeight={750} minHeightMobile={801} idleMount={false} />
        </main>
        <Footer language={language} />
        <ConsentBanner language={language} />

    </div>
    );
}

export default App;
