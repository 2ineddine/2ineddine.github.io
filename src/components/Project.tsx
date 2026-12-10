import React, { useEffect, useState } from "react";
import { covers } from '../assets/images';
import { isTouch } from '../data/site';
import '../assets/styles/Project.scss';

function Project({ language = 'en' }: { language?: 'en' | 'fr' }) {
    const [activeProject, setActiveProject] = useState<string | null>(null);
    const isFrench = language === 'fr';
    const touch = isTouch();
    const hint = isFrench
        ? (touch ? 'toucher pour afficher les détails' : 'cliquer pour afficher les détails')
        : (touch ? 'tap to show more details' : 'click to show more details');
    const [filter, setFilter] = useState<'all' | 'vision' | 'audio' | 'llm' | 'ml'>('all');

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

    const filters: ['all' | 'vision' | 'audio' | 'llm' | 'ml', string][] = [
        ['all', isFrench ? 'Tous' : 'All'],
        ['ml', isFrench ? 'ML' : 'ML'],
        ['vision', isFrench ? 'Vision' : 'Vision'],
        ['audio', 'Audio'],
        ['llm', 'LLM'],
    ];

    const isFeaturedOpen = activeProject === "labor-code";
    const isSourceSeparationOpen = activeProject === "source-separation";
    const isMatchaOpen = activeProject === "matcha";
    const isMotionOpen = activeProject === "motion";
    const isYolo26Open = activeProject === "yolo26";
    const isJungleOpen = activeProject === "jungle";
    const isNvidiaOpen = activeProject === "nvidia";
    const isCreditScoringOpen = activeProject === "credit-scoring";
    const isMotorInsuranceOpen = activeProject === "motor-insurance";

    return(
    <div className="projects-container">
        <h1>{isFrench ? 'Projets personnels' : 'Personal Projects'}</h1>
        <div className="pj-filters" role="tablist" aria-label={isFrench ? 'Filtrer les projets' : 'Filter projects'}>
            {filters.map(([key, label]) => (
                <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'on' : ''} onClick={() => setFilter(key)}>
                    {label}
                </button>
            ))}
        </div>
        <div className="projects-grid" data-filter={filter}>
            <article id="project-nvidia" data-cat="llm" className={`project project-featured ${isNvidiaOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isNvidiaOpen ? null : "nvidia")}
                        aria-expanded={isNvidiaOpen}
                        aria-controls="nvidia-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.nvidia.src}
                            srcSet={covers.nvidia.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.nvidia.width}
                            height={covers.nvidia.height}
                            className="zoom project-featured-image"
                            alt="NVIDIA Nemotron fine-tuning project preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isNvidiaOpen ? null : "nvidia")}
                        aria-expanded={isNvidiaOpen}
                        aria-controls="nvidia-details"
                    >
                        <h2 className="project-featured-title">
                            NVIDIA Nemotron Fine-tuning – Kaggle Competition
                        </h2>
                    </button>
                    <div className="project-details" id="nvidia-details">
                        <p>
                            {isFrench
                                ? 'Fine-tuning du modèle de langage NVIDIA Nemotron-3-Nano-30B à l’aide d’adaptateurs LoRA dans le cadre d’une compétition Kaggle réunissant plus de 17 000 participants. Le projet comprend un pipeline d’entraînement avec masquage des prompts et formatage structuré des réponses, une optimisation de l’entraînement avec la précision bf16, le gradient checkpointing et un scheduler cosinus, ainsi que le déploiement du modèle avec vLLM, permettant de réduire la perte de validation de 0,46 à 0,19.'
                                : 'Fine-tuning of NVIDIA’s Nemotron-3-Nano-30B language model using LoRA adapters for a Kaggle competition with over 17,000 participants. The project includes a training pipeline with prompt masking and structured response formatting, optimized training using bf16 precision, gradient checkpointing, and cosine learning rate scheduling, and model serving with vLLM, reducing validation loss from 0.46 to 0.19.'}
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/NVIDIA-Nemotron-Model-Reasoning-Challenge"
                                target="_blank"
                                rel="noreferrer"
                            >
                                {isFrench ? 'Dépôt GitHub' : 'GitHub Repository'}
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-credit-scoring" data-cat="ml" className={`project project-featured ${isCreditScoringOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isCreditScoringOpen ? null : "credit-scoring")}
                        aria-expanded={isCreditScoringOpen}
                        aria-controls="credit-scoring-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.creditScoring.src}
                            srcSet={covers.creditScoring.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.creditScoring.width}
                            height={covers.creditScoring.height}
                            className="zoom project-featured-image"
                            alt="Explainable credit scoring reasons and model comparison chart"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isCreditScoringOpen ? null : "credit-scoring")}
                        aria-expanded={isCreditScoringOpen}
                        aria-controls="credit-scoring-details"
                    >
                        <h2 className="project-featured-title">
                            Explainable Credit Scoring
                        </h2>
                    </button>
                    <div className="project-details" id="credit-scoring-details">
                        <p>
                            Explainable credit-scoring pipeline on Kaggle Home Credit data: builds a points scorecard and compares LightGBM, XGBoost, CatBoost, TabM, EBM and a blend, with SHAP reason codes, calibration checks and bank-style metrics (AUC, Gini, KS).
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/Explainable-credit-scoring"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-motor-insurance" data-cat="ml" className={`project project-featured ${isMotorInsuranceOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isMotorInsuranceOpen ? null : "motor-insurance")}
                        aria-expanded={isMotorInsuranceOpen}
                        aria-controls="motor-insurance-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.motorInsurance.src}
                            srcSet={covers.motorInsurance.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.motorInsurance.width}
                            height={covers.motorInsurance.height}
                            className="zoom project-featured-image"
                            alt="Lift chart comparing GLM and GBM predicted vs actual claim cost by decile"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isMotorInsuranceOpen ? null : "motor-insurance")}
                        aria-expanded={isMotorInsuranceOpen}
                        aria-controls="motor-insurance-details"
                    >
                        <h2 className="project-featured-title">
                            {isFrench ? 'Tarification automobile' : 'Motor Insurance Pricing'}
                        </h2>
                    </button>
                    <div className="project-details" id="motor-insurance-details">
                        <p>
                            {isFrench
                                ? 'Tarification automobile sur 678 000 contrats français (freMTPL2) : GLM de Poisson pour la fréquence et GLM Gamma pour la sévérité avec écrêtement des sinistres graves, modèles Tweedie et un challenger LightGBM, comparés par Gini, courbes de lift et bootstrap. Une seule interaction âge × bonus-malus permet au GLM d’égaler le GBM. Explications SHAP et étude d’impact tarifaire.'
                                : 'Motor insurance pricing on 678k French policies (freMTPL2): Poisson frequency and Gamma severity GLMs with large-claim capping, Tweedie models and a LightGBM challenger, compared by Gini, lift and bootstrap. One age × bonus-malus interaction lets the GLM match the GBM. SHAP explanations and a tariff impact study.'}
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/motor-insurance-pricing"
                                target="_blank"
                                rel="noreferrer"
                            >
                                {isFrench ? 'Dépôt GitHub' : 'GitHub Repository'}
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-motion" data-cat="vision" className={`project project-featured ${isMotionOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isMotionOpen ? null : "motion")}
                        aria-expanded={isMotionOpen}
                        aria-controls="motion-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.motion.src}
                            srcSet={covers.motion.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.motion.width}
                            height={covers.motion.height}
                            className="zoom project-featured-image"
                            alt="Motion Detection Estimation and Tracking on Images preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isMotionOpen ? null : "motion")}
                        aria-expanded={isMotionOpen}
                        aria-controls="motion-details"
                    >
                        <h2 className="project-featured-title">
                            Motion Detection, Estimation and Tracking on Images
                        </h2>
                    </button>
                    <div className="project-details" id="motion-details">
                        <p>
                            MATLAB-based computer vision toolkit for motion analysis in image sequences. The project implements motion detection, optical flow estimation, and object tracking using methods such as background modeling, block matching, Lucas-Kanade, Horn-Schunck, Particle Filters, and Kalman tracking, with tools for visualization and performance evaluation.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/Motion-Detection-Estimation-and-Tracking-on-Images"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-yolo26" data-cat="vision" className={`project project-featured ${isYolo26Open ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isYolo26Open ? null : "yolo26")}
                        aria-expanded={isYolo26Open}
                        aria-controls="yolo26-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.yolo26.src}
                            srcSet={covers.yolo26.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.yolo26.width}
                            height={covers.yolo26.height}
                            className="zoom project-featured-image"
                            alt="YOLO26 pothole and crack detection preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isYolo26Open ? null : "yolo26")}
                        aria-expanded={isYolo26Open}
                        aria-controls="yolo26-details"
                    >
                        <h2 className="project-featured-title">
                            YOLO26 – Pothole and Crack Detection on Roads
                        </h2>
                    </button>
                    <div className="project-details" id="yolo26-details">
                        <p>
                            Fine-tuned YOLO26n for road anomaly detection on an ~80,000-image multi-source dataset, designing the full data cleaning, merging, and augmentation pipeline, and reaching 72.1% mAP@0.5.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/RoadAnomalyDetection"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-labor-code" data-cat="llm" className={`project project-featured ${isFeaturedOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isFeaturedOpen ? null : "labor-code")}
                        aria-expanded={isFeaturedOpen}
                        aria-controls="labor-code-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.laborCode.src}
                            srcSet={covers.laborCode.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.laborCode.width}
                            height={covers.laborCode.height}
                            className="zoom project-featured-image"
                            alt="Retrieval-Augmented Generation System for French Labor Code preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isFeaturedOpen ? null : "labor-code")}
                        aria-expanded={isFeaturedOpen}
                        aria-controls="labor-code-details"
                    >
                        <h2 className="project-featured-title">
                            Retrieval-Augmented Generation System for French Labor Code
                        </h2>
                    </button>
                    <div className="project-details" id="labor-code-details">
                        <p>
                            Built a retrieval-augmented QA system over the French Labour Code, combining vector-index semantic search with Llama-3-8B generation and deployment on Hugging Face Spaces.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/Retrieval-Augmen-Generation-System-for-French-Labor-Code"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                            <a
                                className="project-action"
                                href="https://huggingface.co/spaces/2ineddine/Retrieval-Augmented-Generation-System-for-French-Labor-Code"
                                target="_blank"
                                rel="noreferrer"
                            >
                                Hugging Face Demo
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-source-separation" data-cat="audio" className={`project project-featured ${isSourceSeparationOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isSourceSeparationOpen ? null : "source-separation")}
                        aria-expanded={isSourceSeparationOpen}
                        aria-controls="source-separation-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.sourceSeparation.src}
                            srcSet={covers.sourceSeparation.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.sourceSeparation.width}
                            height={covers.sourceSeparation.height}
                            className="zoom project-featured-image"
                            alt="Singing voice separation with Deep U-Net preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isSourceSeparationOpen ? null : "source-separation")}
                        aria-expanded={isSourceSeparationOpen}
                        aria-controls="source-separation-details"
                    >
                        <h2 className="project-featured-title">
                            Singing Voice Separation with Deep U-Net
                        </h2>
                    </button>
                    <div className="project-details" id="source-separation-details">
                        <p>
                            Developed a Deep U-Net based source separation system to isolate singing vocals from accompaniment, with an emphasis on clean reconstruction and robust audio separation.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/SINGING-VOICE-SEPARATION-WITH-DEEP-U-NET"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-matcha" data-cat="audio" className={`project project-featured ${isMatchaOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isMatchaOpen ? null : "matcha")}
                        aria-expanded={isMatchaOpen}
                        aria-controls="matcha-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.matcha.src}
                            srcSet={covers.matcha.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.matcha.width}
                            height={covers.matcha.height}
                            className="zoom project-featured-image"
                            alt="Matcha-TTS Implementation Analysis preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isMatchaOpen ? null : "matcha")}
                        aria-expanded={isMatchaOpen}
                        aria-controls="matcha-details"
                    >
                        <h2 className="project-featured-title">
                            Matcha-TTS Implementation Analysis
                        </h2>
                    </button>
                    <div className="project-details" id="matcha-details">
                        <p>
                            A complete PyTorch re-implementation and analysis of the text-to-speech model Matcha-TTS using Optimal-Transport Conditional Flow Matching (OT-CFM). Features a RoPE-based Transformer encoder and 1D U-Net decoder with SnakeBeta activations, achieving state-of-the-art quality (IUT P.808) (MOS 3.86) on the LJ Speech dataset.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://github.com/2ineddine/MatchaTTS-Implementation-Analysis"
                                target="_blank"
                                rel="noreferrer"
                            >
                                GitHub Repository
                            </a>
                        </div>
                    </div>
                </div>
            </article>

            <article id="project-jungle" data-cat="audio" className={`project project-featured ${isJungleOpen ? "is-open" : ""}`}>
                <div className="project-featured-shell">
                    <button
                        type="button"
                        className="project-image-button"
                        onClick={() => setActiveProject(isJungleOpen ? null : "jungle")}
                        aria-expanded={isJungleOpen}
                        aria-controls="jungle-details"
                    >
                        <img
                            loading="lazy"
                            decoding="async"
                            src={covers.jungle.src}
                            srcSet={covers.jungle.srcSet}
                            sizes="(max-width: 900px) min(84vw, 440px), 563px"
                            width={covers.jungle.width}
                            height={covers.jungle.height}
                            className="zoom project-featured-image"
                            alt="Forest acoustic learning preview"
                        />
                        <span className="project-image-hint">{hint}</span>
                    </button>

                    <button
                        type="button"
                        className="project-featured-title-button"
                        onClick={() => setActiveProject(isJungleOpen ? null : "jungle")}
                        aria-expanded={isJungleOpen}
                        aria-controls="jungle-details"
                    >
                        <h2 className="project-featured-title">
                            Self-Supervised Acoustic Representation Learning for Forest Soundscapes
                        </h2>
                    </button>
                    <div className="project-details" id="jungle-details">
                        <p>
                            Trained the DINO ViT-B/8 model via self-supervised learning for acoustic representation using more than 2,000 hours of forest soundscapes in collaboration with IRCAM and MNHN. The learned embeddings enabled similarity search and unsupervised discrimination of acoustic events within the dataset.
                        </p>
                        <div className="project-actions">
                            <a
                                className="project-action"
                                href="https://www.ircam.fr/fr/magazine/sebastien-gaxie--au-coeur-de-la-foret-amazonienne-12"
                                target="_blank"
                                rel="noreferrer"
                            >
                                Project Details
                            </a>
                        </div>
                    </div>
                </div>
            </article>
        </div>
    </div>
    );
}

export default Project;
