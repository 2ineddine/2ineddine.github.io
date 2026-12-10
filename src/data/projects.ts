/**
 * Project cards: text (EN/FR), headline result, stack and links.
 * Order and category come from PROJECTS in site.ts; TypeScript refuses to build if a project there has no entry here.
 * Figures are taken from each project's GitHub README / notebook.
 */
import type { covers } from "../assets/images";
import { PROJECTS } from "./site";

type T = { en: string; fr: string };
export type ProjectId = (typeof PROJECTS)[number]["id"];

export interface ProjectContent {
  cover: keyof typeof covers;
  alt: string;
  title: T;
  text: T;
  /** headline number shown on the cover */
  metric?: { value: T; label: T };
  stack: string[];
  links: { href: string; label: T }[];
}

const GH = "https://github.com/2ineddine/";
const REPO: T = { en: "GitHub Repository", fr: "Dépôt GitHub" };

export const PROJECT_CONTENT: Record<ProjectId, ProjectContent> = {
  nvidia: {
    cover: "nvidia",
    alt: "NVIDIA Nemotron fine-tuning project preview",
    title: { en: "NVIDIA Nemotron Fine-tuning – Kaggle Competition", fr: "Fine-tuning de NVIDIA Nemotron – compétition Kaggle" },
    text: {
      en: "LoRA fine-tuning of NVIDIA’s Nemotron-3-Nano-30B, a mixture-of-experts model with 3B active parameters, for a Kaggle reasoning competition with over 17,000 participants. The pipeline masks the prompt so the model learns only from answers, enforces the \\boxed{} answer format the grader reads, and trains in bf16 with gradient checkpointing and a cosine schedule. Served with vLLM; validation loss fell from 0.46 to 0.19.",
      fr: "Fine-tuning par LoRA de Nemotron-3-Nano-30B de NVIDIA, un modèle à mélange d’experts (3 milliards de paramètres actifs), pour une compétition Kaggle de raisonnement réunissant plus de 17 000 participants. Le pipeline masque le prompt pour n’apprendre que sur les réponses, impose le format \\boxed{} lu par l’évaluateur, et s’entraîne en bf16 avec gradient checkpointing et scheduler cosinus. Servi avec vLLM ; la perte de validation passe de 0,46 à 0,19.",
    },
    metric: { value: { en: "0.46 → 0.19", fr: "0,46 → 0,19" }, label: { en: "validation loss", fr: "perte de validation" } },
    stack: ["PyTorch", "LoRA", "vLLM", "bf16"],
    links: [{ href: GH + "NVIDIA-Nemotron-Model-Reasoning-Challenge", label: REPO }],
  },

  "credit-scoring": {
    cover: "creditScoring",
    alt: "Explainable credit scoring reasons and model comparison chart",
    title: { en: "Explainable Credit Scoring", fr: "Scoring crédit explicable" },
    text: {
      en: "Loan-default prediction on Kaggle’s Home Credit data, set up the way a bank’s risk team works: a points scorecard a credit officer can read, challenged by LightGBM, XGBoost, CatBoost, TabM, an Explainable Boosting Machine and a blend. The blend reaches 0.796 AUC, 8.9 Gini points above the scorecard; every model stays calibrated, and each refusal comes with its four main reasons, read from SHAP values.",
      fr: "Prédiction du défaut de crédit sur les données Kaggle Home Credit, organisée comme le ferait l’équipe risque d’une banque : une grille de score lisible par un chargé de crédit, challengée par LightGBM, XGBoost, CatBoost, TabM, une Explainable Boosting Machine et un blend. Le blend atteint un AUC de 0,796, soit 8,9 points de Gini de plus que la grille ; tous les modèles restent calibrés et chaque refus est justifié par ses quatre principales raisons, tirées des valeurs SHAP.",
    },
    metric: { value: { en: "0.796", fr: "0,796" }, label: { en: "AUC · +8.9 Gini pts vs scorecard", fr: "AUC · +8,9 pts de Gini vs grille" } },
    stack: ["LightGBM", "XGBoost", "CatBoost", "SHAP"],
    links: [{ href: GH + "Explainable-credit-scoring", label: REPO }],
  },

  "motor-insurance": {
    cover: "motorInsurance",
    alt: "Lift chart comparing GLM and GBM predicted vs actual claim cost by decile",
    title: { en: "Motor Insurance Pricing", fr: "Tarification automobile" },
    text: {
      en: "Motor pricing on 678k French policies (freMTPL2): Poisson frequency and Gamma severity GLMs with large claims capped at €50k, Tweedie models and a LightGBM challenger, compared by Gini, lift and bootstrap. One driver age × bonus-malus interaction, found by the GBM, lets the GLM match it on pure premium while staying a table of relativities. SHAP explanations and a tariff impact study close the loop.",
      fr: "Tarification automobile sur 678 000 contrats français (freMTPL2) : GLM de Poisson pour la fréquence et Gamma pour le coût moyen, sinistres graves écrêtés à 50 000 €, modèles Tweedie et un challenger LightGBM, comparés par Gini, courbes de lift et bootstrap. Une seule interaction âge × bonus-malus, repérée par le GBM, permet au GLM de l’égaler sur la prime pure tout en restant une table de coefficients. Explications SHAP et étude d’impact tarifaire.",
    },
    metric: { value: { en: "0.359", fr: "0,359" }, label: { en: "pure-premium Gini · GLM+ = GBM", fr: "Gini prime pure · GLM+ = GBM" } },
    stack: ["GLM", "LightGBM", "Tweedie", "SHAP"],
    links: [{ href: GH + "motor-insurance-pricing", label: REPO }],
  },

  motion: {
    cover: "motion",
    alt: "Motion Detection Estimation and Tracking on Images preview",
    title: { en: "Motion Detection, Estimation and Tracking on Images", fr: "Détection, estimation et suivi du mouvement dans les images" },
    text: {
      en: "MATLAB toolkit covering the three classic motion-analysis tasks on image sequences. Detection: frame differencing, Elgammal’s kernel-density background and PCA eigen-backgrounds. Estimation: full-search and four-step block matching, Lucas-Kanade, Horn-Schunck and Bruhn’s combined local-global optical flow. Tracking: a colour-histogram particle filter and Kalman-based ellipse tracking, with flow visualisation and accuracy metrics.",
      fr: "Boîte à outils MATLAB couvrant les trois tâches classiques d’analyse du mouvement dans des séquences d’images. Détection : différence d’images, modèle de fond par noyaux d’Elgammal et fonds propres par ACP. Estimation : block matching exhaustif et en quatre étapes, flot optique de Lucas-Kanade, Horn-Schunck et Bruhn (local-global). Suivi : filtre particulaire sur histogrammes de couleur et suivi d’ellipses par Kalman, avec visualisation du flot et métriques de précision.",
    },
    metric: { value: { en: "10+", fr: "10+" }, label: { en: "algorithms · detect, estimate, track", fr: "algorithmes · détecter, estimer, suivre" } },
    stack: ["MATLAB", "Optical flow", "Particle filter", "Kalman"],
    links: [{ href: GH + "Motion-Detection-Estimation-and-Tracking-on-Images", label: REPO }],
  },

  yolo26: {
    cover: "yolo26",
    alt: "YOLO26 pothole and crack detection preview",
    title: { en: "YOLO26 – Pothole and Crack Detection on Roads", fr: "YOLO26 – détection de nids-de-poule et de fissures" },
    text: {
      en: "Road-damage detection with YOLO26n, a 2.5M-parameter nano model. I unified four public datasets (RDD2022, SVRDD, UDTIRI and an Italian road set) into consistent pothole and crack labels, then designed the cleaning, merging and augmentation pipeline for the ~80,000-image training set, reaching 72.1% mAP@0.5.",
      fr: "Détection des dégradations de chaussée avec YOLO26n, un modèle nano de 2,5 millions de paramètres. J’ai unifié quatre jeux de données publics (RDD2022, SVRDD, UDTIRI et un jeu de routes italiennes) en classes cohérentes nid-de-poule et fissure, puis conçu le pipeline de nettoyage, de fusion et d’augmentation des quelque 80 000 images d’entraînement, atteignant 72,1 % de mAP@0.5.",
    },
    metric: { value: { en: "4 datasets", fr: "4 jeux" }, label: { en: "unified into one training set", fr: "de données unifiés" } },
    stack: ["YOLO26", "Ultralytics", "Data pipeline"],
    links: [{ href: GH + "RoadAnomalyDetection", label: REPO }],
  },

  "labor-code": {
    cover: "laborCode",
    alt: "Retrieval-Augmented Generation System for French Labor Code preview",
    title: { en: "Retrieval-Augmented Generation System for French Labor Code", fr: "Système RAG pour le Code du travail" },
    text: {
      en: "Question answering over the French Labour Code. Articles are extracted from the official PDF, embedded with all-mpnet-base-v2, stored in PostgreSQL with pgvector and searched with FAISS; the five closest articles ground the answer of a Llama 3.2 model, so each reply rests on the text of the law itself. Live demo on Hugging Face Spaces.",
      fr: "Questions-réponses sur le Code du travail. Les articles sont extraits du PDF officiel, vectorisés avec all-mpnet-base-v2, stockés dans PostgreSQL avec pgvector et recherchés avec FAISS ; les cinq articles les plus proches servent de base à la réponse d’un modèle Llama 3.2, qui s’appuie ainsi sur le texte même de la loi. Démo en ligne sur Hugging Face Spaces.",
    },
    metric: { value: { en: "Live demo", fr: "Démo en ligne" }, label: { en: "on Hugging Face Spaces", fr: "sur Hugging Face Spaces" } },
    stack: ["FAISS", "pgvector", "Llama 3.2", "Gradio"],
    links: [
      { href: GH + "Retrieval-Augmen-Generation-System-for-French-Labor-Code", label: REPO },
      { href: "https://huggingface.co/spaces/2ineddine/Retrieval-Augmented-Generation-System-for-French-Labor-Code", label: { en: "Hugging Face Demo", fr: "Démo Hugging Face" } },
    ],
  },

  "source-separation": {
    cover: "sourceSeparation",
    alt: "Singing voice separation with Deep U-Net preview",
    title: { en: "Singing Voice Separation with Deep U-Net", fr: "Séparation de la voix chantée par U-Net profond" },
    text: {
      en: "Deep U-Net source separation that isolates the singing voice from the accompaniment in music recordings, built for clean vocal reconstruction and robust separation from one song to the next.",
      fr: "Séparation de sources par U-Net profond, qui isole la voix chantée de l’accompagnement dans des enregistrements musicaux, conçue pour une reconstruction vocale propre et une séparation robuste d’un morceau à l’autre.",
    },
    stack: ["U-Net", "Source separation"],
    // The former repository (SINGING-VOICE-SEPARATION-WITH-DEEP-U-NET) returns 404: add the link back once it is public again.
    links: [],
  },

  matcha: {
    cover: "matcha",
    alt: "Matcha-TTS Implementation Analysis preview",
    title: { en: "Matcha-TTS Implementation Analysis", fr: "Matcha-TTS : réimplémentation et analyse" },
    text: {
      en: "Team re-implementation of the Matcha-TTS text-to-speech model in PyTorch: a RoPE Transformer text encoder with monotonic alignment search, and a 1D U-Net decoder with SnakeBeta activations trained by optimal-transport conditional flow matching. On LJ Speech, a listening test with 31 people gave a MOS of 3.86, level with the paper’s 3.84, at a real-time factor of 0.019 on GPU.",
      fr: "Réimplémentation en équipe du modèle de synthèse vocale Matcha-TTS en PyTorch : encodeur de texte Transformer avec RoPE et recherche d’alignement monotone, décodeur U-Net 1D à activations SnakeBeta entraîné par flow matching conditionnel à transport optimal. Sur LJ Speech, un test d’écoute auprès de 31 personnes donne un MOS de 3,86, au niveau des 3,84 de l’article, avec un facteur temps réel de 0,019 sur GPU.",
    },
    metric: { value: { en: "MOS 3.86", fr: "MOS 3,86" }, label: { en: "31 listeners · paper: 3.84", fr: "31 auditeurs · article : 3,84" } },
    stack: ["PyTorch", "Flow matching", "TTS"],
    links: [{ href: GH + "MatchaTTS-Implementation-Analysis", label: REPO }],
  },

  jungle: {
    cover: "jungle",
    alt: "Forest acoustic learning preview",
    title: { en: "Self-Supervised Acoustic Representation Learning for Forest Soundscapes", fr: "Apprentissage auto-supervisé de représentations acoustiques de la forêt" },
    text: {
      en: "Self-supervised training of a DINO ViT-B/8 on more than 2,000 hours of Amazon rainforest soundscapes, in collaboration with IRCAM and the French National Museum of Natural History (MNHN). The learnt embeddings power similarity search and the unsupervised discovery of acoustic events across the recordings.",
      fr: "Entraînement auto-supervisé d’un DINO ViT-B/8 sur plus de 2 000 heures de paysages sonores de la forêt amazonienne, en collaboration avec l’IRCAM et le Muséum national d’histoire naturelle (MNHN). Les représentations apprises permettent la recherche par similarité et la découverte non supervisée d’événements acoustiques dans les enregistrements.",
    },
    metric: { value: { en: "2,000 h", fr: "2 000 h" }, label: { en: "of rainforest recordings", fr: "d’enregistrements en forêt" } },
    stack: ["DINO", "ViT", "Self-supervised"],
    links: [{ href: "https://www.ircam.fr/fr/magazine/sebastien-gaxie--au-coeur-de-la-foret-amazonienne-12", label: { en: "Project Details", fr: "Détails du projet" } }],
  },
};
