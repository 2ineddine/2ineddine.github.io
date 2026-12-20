/**
 * Project cards: text (EN/FR), headline result, stack and links.
 * Order and category come from PROJECTS in site.ts; TypeScript refuses to build if a project there has no entry here.
 * Figures are taken from each project's GitHub README / notebook.
 */
import { PROJECTS } from "./site";

type T = { en: string; fr: string };
export type ProjectId = (typeof PROJECTS)[number]["id"];

export interface ProjectContent {
  /** describes the generated cover (ProjectCover); shown as the figure's caption */
  alt: T;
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
    alt: {
      en: "A reasoning question, the fine-tuned model’s answer in the \\boxed{} format the grader reads, and LoRA adapters on the frozen mixture-of-experts layers",
      fr: "Une question de raisonnement, la réponse du modèle fine-tuné au format \\boxed{} lu par l’évaluateur, et les adaptateurs LoRA sur les couches gelées du mélange d’experts",
    },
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
    alt: {
      en: "A refused loan application, its default-risk gauge and the four main reasons behind the decision",
      fr: "Une demande de crédit refusée, sa jauge de risque de défaut et les quatre principales raisons de la décision",
    },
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
    alt: {
      en: "A car and its yearly premium, which is highest for the youngest drivers",
      fr: "Une voiture et sa prime annuelle, la plus élevée pour les plus jeunes conducteurs",
    },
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
    alt: {
      en: "Video frames in which a walker is detected, its motion estimated and its track followed",
      fr: "Des images d’une vidéo où un piéton est détecté, son mouvement estimé et sa trajectoire suivie",
    },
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
    alt: {
      en: "Dashcam view of a road with a pothole and a crack detected",
      fr: "Vue de caméra embarquée : un nid-de-poule et une fissure détectés sur la route",
    },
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
    alt: {
      en: "A question on paid leave, the article of the French Labour Code it retrieves, and the answer that cites it",
      fr: "Une question sur les congés payés, l’article du Code du travail retrouvé et la réponse qui le cite",
    },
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
    alt: {
      en: "A song split by a U-Net into the singing voice and the accompaniment",
      fr: "Une chanson séparée par un U-Net en voix chantée et accompagnement",
    },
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
    alt: {
      en: "Text turned into speech: flow matching draws a mel spectrogram out of noise, then a waveform is produced",
      fr: "Du texte à la parole : le flow matching fait émerger un spectrogramme mel du bruit, puis une forme d’onde",
    },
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
    alt: {
      en: "A recorder in the rainforest; calls that sound alike are found in the spectrogram",
      fr: "Un enregistreur en forêt amazonienne ; les cris qui se ressemblent sont retrouvés dans le spectrogramme",
    },
    title: { en: "Self-Supervised Acoustic Representation Learning for Forest Soundscapes", fr: "Apprentissage auto-supervisé de représentations acoustiques de la forêt" },
    text: {
      en: "Self-supervised training of a DINO ViT-B/8 on more than 2,000 hours of Amazon rainforest soundscapes, in collaboration with IRCAM and the French National Museum of Natural History (MNHN). The learnt embeddings power similarity search and the unsupervised discovery of acoustic events across the recordings.",
      fr: "Entraînement auto-supervisé d’un DINO ViT-B/8 sur plus de 2 000 heures de paysages sonores de la forêt amazonienne, en collaboration avec l’IRCAM et le Muséum national d’histoire naturelle (MNHN). Les représentations apprises permettent la recherche par similarité et la découverte non supervisée d’événements acoustiques dans les enregistrements.",
    },
    metric: { value: { en: "2,000 h", fr: "2 000 h" }, label: { en: "of rainforest recordings", fr: "d’enregistrements en forêt" } },
    stack: ["DINO", "ViT", "Self-supervised"],
    links: [{ href: "https://www.ircam.fr/fr/magazine/sebastien-gaxie--au-coeur-de-la-foret-amazonienne-12", label: { en: "Project Details", fr: "Détails du projet" } }],
  },

  sevens: {
    alt: {
      en: "A Sevens table built out from the sevens, and the bot playing the two of diamonds from its hand",
      fr: "Une table de Sept construite à partir des 7, et le bot qui joue le 2 de carreau",
    },
    title: { en: "Sevens Card Game – C++ Engine and Strategy", fr: "Jeu de cartes Sevens – moteur C++ et stratégie" },
    text: {
      en: "C++17 engine for the Sevens card game, built with Massyl Adjal. Strategies are compiled as shared libraries and loaded at run time with dlopen, and four modes run anything from a single game to long tournaments. Our bot, Sentinel7, scores each playable card on seven weighted criteria: shed high cards early, unlock its own hand, block the suits opponents need, hold sixes, sevens and eights until under pressure. It finished first in all five tournament line-ups, including a 72,053-round run.",
      fr: "Moteur C++17 du jeu de cartes Sevens, réalisé avec Massyl Adjal. Les stratégies sont compilées en bibliothèques partagées chargées à l’exécution avec dlopen, et quatre modes vont de la partie simple au long tournoi. Notre bot, Sentinel7, note chaque carte jouable sur sept critères pondérés : se défaire tôt des hautes cartes, débloquer sa propre main, bloquer les couleurs dont les adversaires ont besoin, garder les six, sept et huit jusqu’à ce que la pression monte. Il termine premier des cinq configurations de tournoi, dont une de 72 053 manches.",
    },
    metric: { value: { en: "1st", fr: "1er" }, label: { en: "in 5 of 5 tournament line-ups", fr: "dans 5 tournois sur 5" } },
    stack: ["C++17", "dlopen", "Game AI"],
    links: [{ href: GH + "sevens-card-game-strategy", label: REPO }],
  },

  pincherx: {
    alt: {
      en: "The four-joint arm reaching a cube inside its reachable workspace, with the path to the drop zone",
      fr: "Le bras à quatre articulations saisit un cube dans son espace atteignable, avec le trajet vers la zone de dépôt",
    },
    title: { en: "PincherX-100 Robot Arm – Simulation and Control", fr: "Bras robotique PincherX-100 – simulation et commande" },
    text: {
      en: "Modelling and control of the four-joint PincherX-100 arm in Python with ROS and RViz. Forward kinematics follow the Denavit-Hartenberg convention, inverse kinematics are solved in closed form, and an iterative Jacobian controller adds damping and null-space projection. The reachable workspace is derived analytically as a torus, and the arm runs a complete pick-and-place sequence on three objects.",
      fr: "Modélisation et commande du bras PincherX-100 à quatre articulations en Python avec ROS et RViz. Le modèle géométrique direct suit la convention de Denavit-Hartenberg, le modèle inverse est résolu analytiquement, et une commande itérative par jacobienne ajoute amortissement et projection dans le noyau. L’espace de travail est obtenu analytiquement sous forme de tore, et le bras réalise une séquence complète de prise et dépose de trois objets.",
    },
    metric: { value: { en: "4 joints", fr: "4 axes" }, label: { en: "inverse kinematics · pick and place", fr: "modèle inverse · prise et dépose" } },
    stack: ["Python", "ROS", "RViz", "Kinematics"],
    links: [{ href: GH + "Simulation-and-control-of-the-PincherX-100-robot-in-RViz", label: REPO }],
  },

  turtlebot3: {
    alt: {
      en: "TurtleBot3 following the red and green lines, passing an obstacle seen by its LiDAR, then a corridor",
      fr: "Le TurtleBot3 suit les lignes rouge et verte, contourne un obstacle vu par son LiDAR, puis traverse un couloir",
    },
    title: { en: "TurtleBot3 – Autonomous Navigation Challenges", fr: "TurtleBot3 – défis de navigation autonome" },
    text: {
      en: "ROS 2 navigation stack for a TurtleBot3 Burger, run in Gazebo and on the real robot. The camera follows red and green floor lines with OpenCV and takes a roundabout; the LiDAR picks the free side to get past obstacles in the lane, then keeps the robot centred in a corridor from laser scans alone. A separate node tracks a ball and pushes it into a goal.",
      fr: "Pile de navigation ROS 2 pour un TurtleBot3 Burger, testée dans Gazebo et sur le vrai robot. La caméra suit des lignes rouge et verte au sol avec OpenCV et franchit un rond-point ; le LiDAR choisit le côté libre pour contourner les obstacles sur la voie, puis garde le robot centré dans un couloir à partir des seuls balayages laser. Un nœud séparé suit une balle et la pousse dans un but.",
    },
    metric: { value: { en: "3 challenges", fr: "3 défis" }, label: { en: "simulation and real robot", fr: "en simulation et sur robot réel" } },
    stack: ["ROS 2", "OpenCV", "LiDAR", "Gazebo"],
    links: [{ href: GH + "TurtleBot3-trajectory-challenges", label: REPO }],
  },

  turtlebot4: {
    alt: {
      en: "TurtleBot4 sighting a coloured landmark: the EKF estimate stays on the path while wheel odometry drifts",
      fr: "Le TurtleBot4 vise un repère coloré : l’estimation EKF reste sur la trajectoire quand l’odométrie dérive",
    },
    title: { en: "TurtleBot4 – Camera and Odometry Fusion with an EKF", fr: "TurtleBot4 – fusion caméra-odométrie par EKF" },
    text: {
      en: "Indoor localisation of a TurtleBot4 with an Extended Kalman Filter that fuses wheel odometry and camera bearings to known coloured landmarks. Landmarks are detected by HSV segmentation and located with PnP. The work also covers camera calibration and LiDAR-to-camera extrinsic calibration from synchronised rosbag data, with the camera processing and the filter running as two ROS 2 nodes.",
      fr: "Localisation en intérieur d’un TurtleBot4 par un filtre de Kalman étendu qui fusionne l’odométrie des roues et les angles de visée de la caméra vers des amers colorés connus. Les amers sont détectés par segmentation HSV et localisés par PnP. Le travail couvre aussi la calibration de la caméra et la calibration extrinsèque LiDAR-caméra à partir de rosbags synchronisés, le traitement caméra et le filtre tournant dans deux nœuds ROS 2.",
    },
    metric: { value: { en: "EKF", fr: "EKF" }, label: { en: "camera bearings + wheel odometry", fr: "visée caméra + odométrie" } },
    stack: ["ROS 2", "EKF", "OpenCV", "PnP"],
    links: [{ href: GH + "TurtleBot4", label: REPO }],
  },

  "kyc-agent": {
    alt: {
      en: "An ID, a payslip and a bank statement read on the machine, checked against 17 rules; the file that fails a check goes to a person",
      fr: "Une pièce d’identité, une fiche de paie et un relevé bancaire lus sur la machine, contrôlés par 17 règles ; le dossier qui échoue part en revue humaine",
    },
    title: { en: "GenAI KYC Assistant – Local Document Agent", fr: "Assistant KYC génératif – agent documentaire local" },
    text: {
      en: "Bank-account onboarding assistant: it reads an ID, a payslip and a bank statement with OCR and a local Mistral model (Ministral 3 3B on Ollama, CPU-only) into Pydantic records, then a LangGraph workflow applies 17 checks taken from public AML guidance. The passport MRZ is parsed by code and compared with what the model read, so an altered field shows up. Clean files are approved; every other file goes to a person with a briefing written by the model, and each step lands in a hash-chained audit trail. No document leaves the machine (GDPR). 97.5% of fields read exactly on 180 synthetic documents, and all 36 planted anomalies caught by the right rule.",
      fr: "Assistant d’ouverture de compte bancaire : il lit une pièce d’identité, une fiche de paie et un relevé bancaire par OCR et un modèle Mistral local (Ministral 3 3B sous Ollama, sur CPU) pour en tirer des enregistrements Pydantic, puis un workflow LangGraph applique 17 contrôles issus des recommandations publiques de lutte anti-blanchiment. La bande MRZ du passeport est décodée par le code et comparée à la lecture du modèle, si bien qu’un champ modifié est repéré. Les dossiers propres sont validés ; tous les autres partent vers une personne avec une note rédigée par le modèle, et chaque étape est inscrite dans un journal d’audit chaîné par hachage. Aucun document ne quitte la machine (RGPD). 97,5 % des champs lus exactement sur 180 documents synthétiques, et les 36 anomalies introduites détectées par la bonne règle.",
    },
    metric: { value: { en: "36 / 36", fr: "36 / 36" }, label: { en: "planted anomalies caught · 97.5% fields exact", fr: "anomalies détectées · 97,5 % de champs exacts" } },
    stack: ["Ollama", "Mistral", "LangGraph", "Pydantic", "OCR"],
    links: [{ href: GH + "kyc-document-agent", label: REPO }],
  },
};
