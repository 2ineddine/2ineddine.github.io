import React, { useCallback, useEffect, useState } from "react";
import Main from "./components/Main";
import Navigation from "./components/Navigation";
import Footer from "./components/Footer";
import LazySection from "./components/LazySection";
import ConsentBanner from "./components/ConsentBanner";
import { initTracking } from "./lib/tracking";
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
import './assets/styles/paper.scss'; // the site's skin (a printed technical report): loaded last, overrides theme/polish/nav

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
        document.body.style.background = mode === 'dark' ? '#161513' : '#f7f5f0';
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#161513' : '#f7f5f0');
    }, [mode]);
    useEffect(() => { write('lang', language); document.documentElement.lang = language; }, [language]);

    const toggleMode = useCallback(() => setMode((m) => (m === 'dark' ? 'light' : 'dark')), []);

    useEffect(() => { window.scrollTo({top: 0, left: 0, behavior: 'smooth'}); }, []);
    useEffect(() => mountRemainingWhenIdle(6000), []);
    useEffect(() => initTracking(), []);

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
            <LazySection id="projects" loader={loadProject} language={language} minHeight={3898} minHeightMobile={762} />
            <LazySection id="activity" loader={loadActivity} language={language} minHeight={746} minHeightMobile={815} />
            <LazySection id="expertise" loader={loadExpertise} language={language} minHeight={806} minHeightMobile={1220} />
            <LazySection id="history" loader={loadTimeline} language={language} minHeight={938} minHeightMobile={1140} />
            <LazySection id="languages" loader={loadLanguages} language={language} minHeight={244} minHeightMobile={186} />
            <LazySection id="certifications" loader={loadCertifications} language={language} minHeight={1099} minHeightMobile={1787} />
            <LazySection id="programming-languages" loader={loadProgramming} language={language} minHeight={714} minHeightMobile={1029} />
            <LazySection id="contact" loader={loadContact} language={language} minHeight={708} minHeightMobile={768} idleMount={false} />
        </main>
        <Footer language={language} />
        <ConsentBanner language={language} />

    </div>
    );
}

export default App;
