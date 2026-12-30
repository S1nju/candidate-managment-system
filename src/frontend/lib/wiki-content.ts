/**
 * Content of the in-app wiki (dashboard/wiki): how to create and edit each element.
 * Kept out of translations.ts because it is long-form text, one tree per language.
 */

export type WikiIcon =
  | "overview"
  | "library"
  | "companies"
  | "editor"
  | "products"
  | "questionnaire"
  | "agencies"
  | "signatures"
  | "candidates"
  | "users"

export interface WikiBlock {
  title: string
  steps: string[]
}

export interface WikiSection {
  id: string
  icon: WikiIcon
  title: string
  summary: string
  href?: string
  blocks: WikiBlock[]
  tips?: string[]
}

export interface WikiContent {
  title: string
  subtitle: string
  toc: string
  open: string
  tips: string
  search: string
  no_result: string
  sections: WikiSection[]
}

const fr: WikiContent = {
  title: "Wiki",
  subtitle: "Comment créer et modifier chaque élément de signMe, dans l'ordre de mise en place.",
  toc: "Sommaire",
  open: "Ouvrir l'écran",
  tips: "Bon à savoir",
  search: "Rechercher dans le wiki…",
  no_result: "Aucune section ne correspond à cette recherche.",
  sections: [
    {
      id: "overview",
      icon: "overview",
      title: "Vue d'ensemble : l'ordre de mise en place",
      summary:
        "Un candidat postule via le lien d'une agence, choisit son statut (AUTO ou VDI) et ses produits. signMe génère alors un contrat par société, avec la grille tarifaire qui correspond, puis le candidat signe et l'administrateur contresigne.",
      blocks: [
        {
          title: "Paramétrer dans cet ordre",
          steps: [
            "Bibliothèque : déposer les grilles tarifaires et les annexes en PDF.",
            "Signatures : enregistrer la signature de la société ou de l'administrateur.",
            "Sociétés : créer chaque société puis déposer son modèle de contrat.",
            "Positionnement des champs : placer les données du candidat, les signatures et les paraphes sur le modèle, et vérifier avec « Aperçu du rendu ».",
            "Produits : créer les produits de chaque société et choisir leurs grilles AUTO et VDI par défaut.",
            "Questionnaire : régler les questions communes, AUTO, VDI, puis celles de chaque produit.",
            "Agences : créer une agence par ville, cocher ses offres (société × produit) et choisir les grilles.",
            "Diffuser le lien public ou le QR code de l'agence.",
          ],
        },
        {
          title: "Ensuite, pour chaque candidature",
          steps: [
            "Vérifier la candidature (statut « À vérifier »).",
            "Envoyer la demande de signature au candidat.",
            "Le candidat signe : le statut passe à « En attente de l'admin ».",
            "L'administrateur contresigne (signature et paraphes) dans une fenêtre plein écran. S'il y a plusieurs contrats, « Signer et passer au suivant » enchaîne directement sur le contrat suivant ; une fois le dernier signé, le contrat est « Signé ».",
          ],
        },
      ],
    },
    {
      id: "library",
      icon: "library",
      title: "Bibliothèque de documents",
      summary:
        "PDF réutilisables (grilles tarifaires, annexes) ajoutés à la fin des contrats générés. On peut y placer des zones de signature, de paraphe et de texte.",
      href: "/dashboard/library",
      blocks: [
        {
          title: "Créer un document",
          steps: [
            "Cliquer sur « Ajouter un document ».",
            "Saisir un nom explicite (ex. « Grille Free AUTO 2027 ») et, si besoin, une description.",
            "Choisir le fichier PDF puis « Enregistrer ».",
          ],
        },
        {
          title: "Modifier le titre ou la description",
          steps: [
            "Cliquer sur le crayon en haut de la carte du document.",
            "Modifier le nom ou la description puis « Enregistrer ».",
            "Le fichier PDF et ses éléments de signature sont conservés : inutile de supprimer et de redéposer le document.",
          ],
        },
        {
          title: "Remplacer le fichier",
          steps: [
            "Cliquer sur « Remplacer le fichier » et choisir le nouveau PDF.",
            "Les contrats déjà signés ne changent pas. Les contrats non signés reprennent le nouveau fichier à la prochaine régénération.",
            "Vérifier ensuite les éléments de signature si la mise en page du PDF a changé.",
          ],
        },
        {
          title: "Placer les éléments de signature",
          steps: [
            "Cliquer sur « Éléments de signature ».",
            "Ajouter une signature ou des initiales du candidat, une signature ou un paraphe de l'administrateur, ou un champ texte du candidat.",
            "Glisser chaque élément à sa place. Il s'aimante sur les bords et le centre des autres éléments et sur le milieu de la page (lignes roses). Maintenir Alt pour le déplacer librement.",
            "Régler la largeur et la hauteur dans le panneau, puis « Enregistrer ».",
          ],
        },
      ],
      tips: [
        "Supprimer un document le retire de tous les contrats qui l'utilisent : préférer « Remplacer le fichier » ou le renommage.",
      ],
    },
    {
      id: "signatures",
      icon: "signatures",
      title: "Signatures enregistrées",
      summary:
        "Signatures de la société ou de l'administrateur, réutilisées comme signature fixe sur les modèles et comme tampon lors de la contresignature.",
      href: "/dashboard/signatures",
      blocks: [
        {
          title: "Créer une signature",
          steps: [
            "Onglet « Dessiner » : signer dans le cadre. Onglet « Téléverser » : déposer une image de la signature.",
            "Renseigner les initiales et la date si besoin, puis enregistrer.",
          ],
        },
        {
          title: "Modifier une signature",
          steps: [
            "Une signature ne se modifie pas : en créer une nouvelle, puis supprimer l'ancienne avec la corbeille.",
            "Les contrats déjà signés gardent l'ancienne image.",
          ],
        },
      ],
    },
    {
      id: "companies",
      icon: "companies",
      title: "Sociétés et modèles de contrat",
      summary:
        "Chaque société a ses propres modèles de contrat. Les grilles tarifaires ne se règlent pas ici mais dans les produits et les agences.",
      href: "/dashboard/companies",
      blocks: [
        {
          title: "Créer une société",
          steps: [
            "Cliquer sur « Nouvelle société », saisir le nom et choisir une couleur.",
            "Ouvrir « Modèles de contrat » sur la carte de la société.",
          ],
        },
        {
          title: "Ajouter un modèle de contrat",
          steps: [
            "Déposer le modèle en PDF (ou DOCX), 5 Mo maximum.",
            "Choisir à quels candidats il s'applique : AUTO et VDI, AUTO uniquement ou VDI uniquement.",
            "Dans « Style du texte », choisir la police et la taille utilisées pour écrire les valeurs sur le PDF.",
            "Ouvrir le positionnement des champs (voir la section suivante).",
            "Si besoin, ajouter des annexes automatiques : des documents de la bibliothèque ajoutés à la fin du contrat selon les réponses du candidat.",
          ],
        },
        {
          title: "Modifier une société ou un modèle",
          steps: [
            "Crayon de la carte : renommer la société ou changer sa couleur.",
            "« Remplacer le fichier » : changer le PDF du modèle en conservant ses champs positionnés. Les vérifier avec « Aperçu du rendu ».",
            "Après une modification, utiliser « Regénérer les contrats » sur la fiche d'un candidat pour reconstruire ses contrats non signés.",
          ],
        },
      ],
      tips: ["Supprimer une société supprime aussi ses modèles de contrat et ses offres dans les agences."],
    },
    {
      id: "editor",
      icon: "editor",
      title: "Positionnement des champs sur un contrat",
      summary:
        "L'éditeur place sur le modèle les données du candidat, la date, les signatures et les paraphes. Le texte est affiché dans la police et la taille du contrat.",
      href: "/dashboard/companies",
      blocks: [
        {
          title: "Placer un élément",
          steps: [
            "Colonne de gauche : cliquer sur un champ du formulaire ou sur un outil (signature ou initiales du candidat, zone de texte libre du candidat, signature ou paraphe de l'administrateur, date du jour, signature de la société).",
            "L'élément apparaît sur la page affichée : le glisser à sa place.",
            "Code couleur : bleu = à remplir par le candidat, orange = à remplir par l'administrateur, gris = rempli automatiquement (réponses du formulaire, date).",
            "Texte : le point bleu marque le début du texte, à placer au début de la ligne pointillée du contrat.",
            "Signature, paraphe, initiales ou zone de texte libre : la zone est centrée sur sa position. La poignée en bas à droite change sa taille. La zone de texte libre accepte un texte long sur plusieurs lignes : prévoir une zone assez grande, la police est réduite si le texte déborde.",
          ],
        },
        {
          title: "Aligner deux éléments",
          steps: [
            "Avec « Aimanter » activé, un élément déplacé s'accroche aux bords et aux centres des autres éléments de la page, ainsi qu'au milieu de la page. Une ligne rose indique l'alignement trouvé.",
            "Le bouton « Grille » ajoute une grille magnétique de 1 %, 2,5 % ou 5 % (cliquer plusieurs fois pour changer le pas).",
            "Maintenir Alt (Option sur Mac) pendant le déplacement pour ignorer l'aimantation.",
            "Pour un réglage fin : sélectionner l'élément puis utiliser les flèches (Maj pour un pas plus grand) ou saisir X et Y dans le panneau « Sélection ».",
          ],
        },
        {
          title: "Vérifier et enregistrer",
          steps: [
            "« Aperçu du rendu » génère le vrai PDF avec des valeurs d'exemple. Les zones de signature y apparaissent en bleu.",
            "Corriger si besoin, puis « Enregistrer ».",
            "Supprimer un élément : le sélectionner puis appuyer sur Suppr, ou utiliser le bouton « Retirer ».",
          ],
        },
      ],
      tips: [
        "Les paraphes de l'administrateur sont apposés au moment de la contresignature, sur la page de signature admin. L'administrateur choisit son style d'écriture ; ses initiales et sa police sont reprises pour les paraphes suivants, y compris sur les contrats enchaînés.",
        "Les zones du candidat (signature, initiales, champ texte) sont remplies par le candidat sur sa page de signature.",
      ],
    },
    {
      id: "products",
      icon: "products",
      title: "Produits",
      summary:
        "Un produit appartient à une société : le Free de GOVAD et le Free de JUSTCOST sont deux produits distincts. Les grilles par défaut pré-remplissent les nouvelles offres des agences.",
      href: "/dashboard/products",
      blocks: [
        {
          title: "Créer un produit",
          steps: [
            "Cliquer sur « Nouveau produit », saisir le nom et choisir la société.",
            "Choisir la grille par défaut AUTO et la grille par défaut VDI (des PDF de la bibliothèque).",
            "Créer le produit.",
          ],
        },
        {
          title: "Modifier un produit",
          steps: [
            "Crayon de la ligne : renommer le produit ou changer ses grilles par défaut.",
            "Changer une grille par défaut ne modifie pas les offres existantes : modifier aussi les offres dans les agences concernées.",
            "La société ne peut plus être changée une fois le produit proposé dans une agence : créer un nouveau produit à la place.",
          ],
        },
        {
          title: "Questions propres au produit",
          steps: [
            "Sur la page Sociétés, bouton « Questions » du produit.",
            "Ces questions ne sont posées qu'aux candidats qui choisissent ce produit, et ne remplissent que le contrat de cette société.",
          ],
        },
      ],
    },
    {
      id: "questionnaire",
      icon: "questionnaire",
      title: "Questionnaire",
      summary:
        "Toutes les agences posent les mêmes questions : informations personnelles, puis AUTO ou VDI selon le choix du candidat, puis les questions de chaque produit choisi.",
      href: "/dashboard/questionnaire",
      blocks: [
        {
          title: "Modifier une partie",
          steps: [
            "Ouvrir la partie voulue : questions communes, AUTO ou VDI.",
            "Ajouter, réordonner ou modifier les champs, puis enregistrer.",
            "Le nom d'un champ devient la variable disponible dans les modèles de contrat : le renommer oblige à le replacer dans l'éditeur.",
          ],
        },
        {
          title: "Éviter les doublons",
          steps: [
            "Si un même nom de champ est demandé dans deux parties qui remplissent le même contrat, la dernière réponse écrase l'autre.",
            "L'écran signale ces doublons : renommer l'un des deux champs.",
          ],
        },
      ],
    },
    {
      id: "agencies",
      icon: "agencies",
      title: "Agences et offres",
      summary:
        "Une agence par ville, avec son lien public, son QR code et ses offres (société × produit), chacune avec une grille AUTO et une grille VDI.",
      href: "/dashboard/agencies",
      blocks: [
        {
          title: "Créer une agence",
          steps: [
            "Cliquer sur « Nouvelle agence » et saisir la ville.",
            "Dans « Paramètres » : statut actif, « Visible par le rôle » (uniquement les rôles sur mesure, voir « Utilisateurs et rôles »), vérification d'identité (KYC).",
            "Copier le lien public ou télécharger le QR code pour le diffuser.",
          ],
        },
        {
          title: "Configurer les offres",
          steps: [
            "Cliquer sur « Configurer ».",
            "Cocher les produits proposés par chaque société dans cette agence.",
            "Pour chaque offre, choisir la grille AUTO et la grille VDI annexées au contrat (pré-remplies avec les grilles par défaut du produit).",
            "Cliquer sur « Enregistrer les offres ».",
          ],
        },
        {
          title: "Modifier ou fermer une agence",
          steps: [
            "Les paramètres et les offres se modifient à tout moment. Les nouveaux contrats prennent la nouvelle configuration.",
            "Passer l'agence en « Inactive » ferme son lien public sans perdre les candidats.",
          ],
        },
      ],
    },
    {
      id: "candidates",
      icon: "candidates",
      title: "Candidats et signature",
      summary:
        "Une candidature passe par les statuts À vérifier → En attente du candidat → En attente de l'admin → Signé (ou Rejeté).",
      href: "/dashboard/candidates",
      blocks: [
        {
          title: "Traiter une candidature",
          steps: [
            "Ouvrir la fiche du candidat : réponses, pièces jointes et rapport de vérification d'identité.",
            "Corriger si besoin les champs dynamiques. Ils seront utilisés à la prochaine génération.",
            "« Regénérer les contrats » reconstruit les contrats non signés avec la configuration actuelle. Les contrats signés sont conservés.",
            "Cliquer sur « Envoyer pour signature » : le candidat reçoit un lien. « Renvoyer la demande » en envoie un nouveau.",
          ],
        },
        {
          title: "Côté candidat",
          steps: [
            "Le candidat ouvre le lien et parcourt chaque document.",
            "Il remplit les zones surlignées : signature, initiales (une par une), zones de texte libre (texte sur plusieurs lignes). Pour la signature et les initiales, il choisit un style d'écriture parmi cinq polices manuscrites ; les initiales et la police choisies sont reprises dans la zone d'initiales suivante, il n'a plus qu'à valider.",
            "Une fois tout signé, le dossier passe « En attente de l'admin ».",
          ],
        },
        {
          title: "Contresigner (administrateur)",
          steps: [
            "Sur la fiche, ouvrir la signature du contrat.",
            "Zones « Tampon » : cliquer sur une zone vide puis choisir une signature enregistrée. Cliquer sur une signature remplit toutes les zones vides.",
            "Zones « Paraphe » : cliquer sur une zone vide, vérifier les initiales proposées puis valider. Chaque zone de paraphe se remplit séparément.",
            "Valider pour signer le contrat, ou le rejeter avec un motif.",
          ],
        },
      ],
    },
    {
      id: "users",
      icon: "users",
      title: "Utilisateurs et rôles",
      summary:
        "Un rôle par agence pour ses managers : le rôle décide quelles agences ils voient (via la page Agences) et ce qu'ils peuvent faire (via les droits cochés).",
      href: "/dashboard/admin/roles",
      blocks: [
        {
          title: "Comment fonctionnent les rôles",
          steps: [
            "Un rôle sur mesure correspond à une agence, par exemple « Nancy » pour les managers de Nancy.",
            "Ce qu'un manager voit : les candidats des agences liées à son rôle. Le lien se fait dans Agences → Paramètres → « Visible par le rôle ».",
            "Ce qu'un manager peut faire : les droits cochés sur son rôle (modifier, inviter, signer, supprimer, catalogue…).",
            "Les deux sont nécessaires : un rôle sans agence liée voit une liste vide, un rôle sans le droit « Voir les candidats de ses agences » ne voit rien non plus.",
            "Un utilisateur peut avoir plusieurs rôles : il voit les agences de tous ses rôles et cumule leurs droits.",
          ],
        },
        {
          title: "Mettre en place une agence et son manager",
          steps: [
            "Page Rôles, « Créer un rôle » : le nommer comme l'agence (ex. « Nancy ») et garder les droits proposés, ou en cocher d'autres.",
            "Page Agences, agence concernée, « Paramètres » : choisir ce rôle dans « Visible par le rôle », puis enregistrer.",
            "Page Utilisateurs : créer le compte du manager (nom, e-mail, mot de passe temporaire) et lui attribuer ce rôle.",
          ],
        },
        {
          title: "Régler les droits d'un rôle",
          steps: [
            "Page Rôles, « Modifier » : cocher ou décocher les droits, section par section (Candidats, Documents, Catalogue, Système). Chaque section a une case « Tout cocher ».",
            "« Voir tous les candidats (toutes agences) » lève le filtre par agence : à réserver au siège.",
            "Les menus et boutons non autorisés disparaissent de l'interface ; le serveur les refuse aussi.",
          ],
        },
        {
          title: "Gérer les utilisateurs",
          steps: [
            "Page Utilisateurs, « Ajouter un utilisateur » : nom complet, e-mail, mot de passe temporaire et rôles.",
            "Cocher « Forcer le changement de mot de passe à la première connexion » si besoin.",
            "Menu « Actions » : réinitialiser le mot de passe, supprimer ou restaurer l'utilisateur.",
          ],
        },
      ],
      tips: [
        "Les rôles admin et worker sont des rôles système : admin a tous les droits et voit tous les candidats. Ils ne peuvent être ni renommés, ni supprimés, ni liés à une agence.",
        "Un rôle encore attribué à des utilisateurs ne peut pas être supprimé.",
        "« Gérer les utilisateurs » et « Gérer les rôles » sont des droits sensibles : ils permettent de s'attribuer d'autres droits, voire le rôle admin.",
      ],
    },
  ],
}

const en: WikiContent = {
  title: "Wiki",
  subtitle: "How to create and edit each element of signMe, in setup order.",
  toc: "Contents",
  open: "Open screen",
  tips: "Good to know",
  search: "Search the wiki…",
  no_result: "No section matches this search.",
  sections: [
    {
      id: "overview",
      icon: "overview",
      title: "Overview: setup order",
      summary:
        "A candidate applies through an agency link, picks a status (AUTO or VDI) and products. signMe generates one contract per company with the matching price grid, the candidate signs, then the admin countersigns.",
      blocks: [
        {
          title: "Set up in this order",
          steps: [
            "Library: upload price grids and annexes (PDF).",
            "Signatures: save the company or admin signature.",
            "Companies: create each company and upload its contract template.",
            "Field placement: place candidate data, signatures and initials on the template; check with \"Render preview\".",
            "Products: create each company's products with their default AUTO and VDI grids.",
            "Questionnaire: set the common, AUTO, VDI and per-product questions.",
            "Agencies: one agency per city, tick its offers (company × product) and pick the grids.",
            "Share the agency public link or QR code.",
          ],
        },
        {
          title: "Then, for each application",
          steps: [
            "Review the application (status \"To review\").",
            "Send the signature request to the candidate.",
            "The candidate signs: status becomes \"Waiting for admin\".",
            "The admin countersigns (signature and initials) in a full-screen view. With several contracts, \"Sign and go to next\" moves straight to the next one; once the last is signed, the contract is \"Signed\".",
          ],
        },
      ],
    },
    {
      id: "library",
      icon: "library",
      title: "Document library",
      summary:
        "Reusable PDFs (price grids, annexes) appended to generated contracts. Signature, initials and text boxes can be placed on them.",
      href: "/dashboard/library",
      blocks: [
        {
          title: "Create a document",
          steps: [
            "Click \"Add document\".",
            "Enter a clear name (e.g. \"Free AUTO grid 2027\") and an optional description.",
            "Pick the PDF file, then \"Save\".",
          ],
        },
        {
          title: "Edit title or description",
          steps: [
            "Click the pencil at the top of the document card.",
            "Change the name or description, then \"Save\".",
            "The PDF and its signature elements are kept: no need to delete and re-upload.",
          ],
        },
        {
          title: "Replace the file",
          steps: [
            "Click \"Replace file\" and pick the new PDF.",
            "Signed contracts are unchanged; unsigned contracts use the new file on next regeneration.",
            "Check the signature elements if the PDF layout changed.",
          ],
        },
        {
          title: "Place signature elements",
          steps: [
            "Click \"Signature elements\".",
            "Add a candidate signature / initials, an admin signature / initials, or a candidate text field.",
            "Drag each element into place: it snaps to the edges and centers of the other elements and to the page middle (pink lines). Hold Alt to move freely.",
            "Adjust width and height in the panel, then \"Save\".",
          ],
        },
      ],
      tips: ["Deleting a document removes it from every contract using it: prefer replacing the file or renaming."],
    },
    {
      id: "signatures",
      icon: "signatures",
      title: "Saved signatures",
      summary: "Company or admin signatures, reused as fixed signatures on templates and as stamps when countersigning.",
      href: "/dashboard/signatures",
      blocks: [
        {
          title: "Create a signature",
          steps: [
            "\"Draw\" tab: sign in the box. \"Upload\" tab: upload an image of the signature.",
            "Fill in initials and date if needed, then save.",
          ],
        },
        {
          title: "Edit a signature",
          steps: [
            "A signature cannot be edited: create a new one, then delete the old one with the bin.",
            "Already signed contracts keep the old image.",
          ],
        },
      ],
    },
    {
      id: "companies",
      icon: "companies",
      title: "Companies and contract templates",
      summary: "Each company has its own contract templates. Price grids are set on products and agencies, not here.",
      href: "/dashboard/companies",
      blocks: [
        {
          title: "Create a company",
          steps: ["Click \"New company\", enter the name and pick a color.", "Open \"Contract templates\" on the company card."],
        },
        {
          title: "Add a contract template",
          steps: [
            "Upload the template (PDF or DOCX, 5 MB max).",
            "Choose which candidates it applies to: AUTO and VDI, AUTO only or VDI only.",
            "In \"Text style\", pick the font and size used to write values on the PDF.",
            "Open the field placement editor (next section).",
            "Optionally add automatic annexes: library documents appended depending on the candidate's answers.",
          ],
        },
        {
          title: "Edit a company or template",
          steps: [
            "Card pencil: rename the company or change its color.",
            "\"Replace file\": change the template PDF while keeping placed fields; check with \"Render preview\".",
            "After a change, use \"Regenerate contracts\" on a candidate page to rebuild their unsigned contracts.",
          ],
        },
      ],
      tips: ["Deleting a company also deletes its contract templates and its agency offers."],
    },
    {
      id: "editor",
      icon: "editor",
      title: "Placing fields on a contract",
      summary:
        "The editor places candidate data, date, signatures and initials on the template. Text is shown in the contract font and size.",
      href: "/dashboard/companies",
      blocks: [
        {
          title: "Place an element",
          steps: [
            "Left column: click a form field or a tool (candidate signature / initials, candidate free text box, admin signature / initials, today's date, company signature).",
            "It appears on the current page: drag it into place.",
            "Colour code: blue = filled in by the candidate, orange = filled in by the admin, grey = filled in automatically (form answers, date).",
            "Text: the blue dot marks where the text starts; put it at the start of the dotted line.",
            "Signature, initials and free text boxes are centered on their position; the bottom-right handle resizes them. The free text box takes long, multi-line text: make it large enough, the font shrinks if the text overflows.",
          ],
        },
        {
          title: "Align two elements",
          steps: [
            "With \"Snap\" on, a moved element snaps to the edges and centers of the other elements on the page and to the page middle; a pink line shows the alignment.",
            "\"Grid\" adds a magnetic grid of 1 %, 2.5 % or 5 % (click again to change the step).",
            "Hold Alt (Option on Mac) while dragging to ignore snapping.",
            "Fine-tune: select the element, then use the arrow keys (Shift = bigger step) or type X / Y in the \"Selection\" panel.",
          ],
        },
        {
          title: "Check and save",
          steps: [
            "\"Render preview\" generates the real PDF with sample values; signature boxes show in blue.",
            "Adjust if needed, then \"Save\".",
            "Remove an element: select it and press Delete, or use \"Remove\".",
          ],
        },
      ],
      tips: [
        "Admin initials are applied when countersigning, on the admin signing page. The admin picks a handwriting font; their initials and font are pre-filled for the next initials boxes, including on chained contracts.",
        "Candidate boxes (signature, initials, text field) are filled in by the candidate on their signing page.",
      ],
    },
    {
      id: "products",
      icon: "products",
      title: "Products",
      summary:
        "A product belongs to one company (GOVAD's Free ≠ JUSTCOST's Free). Default grids pre-fill new agency offers.",
      href: "/dashboard/products",
      blocks: [
        {
          title: "Create a product",
          steps: [
            "Click \"New product\", enter the name and pick the company.",
            "Pick the default AUTO grid and default VDI grid (library PDFs).",
            "Create.",
          ],
        },
        {
          title: "Edit a product",
          steps: [
            "Row pencil: rename or change default grids.",
            "Changing a default grid does not update existing offers: also edit the offers in the agencies concerned.",
            "The company is locked once the product is offered in an agency: create a new product instead.",
          ],
        },
        {
          title: "Product-specific questions",
          steps: [
            "Companies page, product \"Questions\" button.",
            "Only asked to candidates choosing this product; they only fill this company's contract.",
          ],
        },
      ],
    },
    {
      id: "questionnaire",
      icon: "questionnaire",
      title: "Questionnaire",
      summary:
        "Every agency asks the same questions: personal details, then AUTO or VDI depending on the candidate's choice, then each chosen product's questions.",
      href: "/dashboard/questionnaire",
      blocks: [
        {
          title: "Edit a part",
          steps: [
            "Open the part: common questions, AUTO or VDI.",
            "Add, reorder or edit fields, then save.",
            "A field name becomes a variable in contract templates: renaming it means placing it again in the editor.",
          ],
        },
        {
          title: "Avoid duplicates",
          steps: [
            "If the same field name is asked in two parts filling the same contract, the last answer overwrites the other.",
            "The screen flags these duplicates: rename one of them.",
          ],
        },
      ],
    },
    {
      id: "agencies",
      icon: "agencies",
      title: "Agencies and offers",
      summary:
        "One agency per city, with its public link, QR code and offers (company × product), each with an AUTO grid and a VDI grid.",
      href: "/dashboard/agencies",
      blocks: [
        {
          title: "Create an agency",
          steps: [
            "Click \"New agency\" and enter the city.",
            "In \"Settings\": active status, \"Visible to role\" (custom roles only, see \"Users and roles\"), identity verification (KYC).",
            "Copy the public link or download the QR code to share it.",
          ],
        },
        {
          title: "Configure offers",
          steps: [
            "Click \"Configure\".",
            "Tick the products each company offers in this agency.",
            "For each offer, pick the AUTO grid and the VDI grid appended to the contract (pre-filled from the product defaults).",
            "Click \"Save offers\".",
          ],
        },
        {
          title: "Edit or close an agency",
          steps: [
            "Settings and offers can be changed at any time; new contracts use the new setup.",
            "Setting the agency to \"Inactive\" closes its public link without losing candidates.",
          ],
        },
      ],
    },
    {
      id: "candidates",
      icon: "candidates",
      title: "Candidates and signing",
      summary: "An application goes To review → Waiting for candidate → Waiting for admin → Signed (or Rejected).",
      href: "/dashboard/candidates",
      blocks: [
        {
          title: "Handle an application",
          steps: [
            "Open the candidate page: answers, attachments and identity verification report.",
            "Fix dynamic fields if needed; they are used on next generation.",
            "\"Regenerate contracts\" rebuilds unsigned contracts with the current setup (signed ones are kept).",
            "Click \"Send for signature\": the candidate receives a link. \"Resend request\" sends a new one.",
          ],
        },
        {
          title: "Candidate side",
          steps: [
            "The candidate opens the link and goes through each document.",
            "They fill the highlighted boxes: signature, initials (one by one), free text boxes (multi-line text). For signature and initials they pick one of five handwriting fonts; the chosen initials and font are pre-filled in the next initials box, so a single click confirms it.",
            "Once everything is signed, the file becomes \"Waiting for admin\".",
          ],
        },
        {
          title: "Countersign (admin)",
          steps: [
            "On the candidate page, open the contract signing.",
            "\"Stamp\" boxes: click an empty box and pick a saved signature; clicking a signature fills every empty box.",
            "\"Initials\" boxes: click an empty box, check the suggested initials and confirm; each initials box is filled in separately.",
            "Confirm to sign the contract, or reject it with a reason.",
          ],
        },
      ],
    },
    {
      id: "users",
      icon: "users",
      title: "Users and roles",
      summary:
        "One role per agency for its managers: the role decides which agencies they see (via the Agencies page) and what they can do (via the ticked rights).",
      href: "/dashboard/admin/roles",
      blocks: [
        {
          title: "How roles work",
          steps: [
            "A custom role matches an agency, for example \"Nancy\" for the Nancy managers.",
            "What a manager sees: the candidates of the agencies linked to their role. The link is set in Agencies → Settings → \"Visible to role\".",
            "What a manager can do: the rights ticked on their role (edit, invite, sign, delete, catalog…).",
            "Both are needed: a role with no linked agency sees an empty list, and a role without \"View candidates of their agencies\" sees nothing either.",
            "A user can have several roles: they see the agencies of all their roles and get all their rights.",
          ],
        },
        {
          title: "Set up an agency and its manager",
          steps: [
            "Roles page, \"Create role\": name it after the agency (e.g. \"Nancy\") and keep the suggested rights, or tick others.",
            "Agencies page, the agency, \"Settings\": pick this role in \"Visible to role\", then save.",
            "Users page: create the manager's account (name, email, temporary password) and give them this role.",
          ],
        },
        {
          title: "Set a role's rights",
          steps: [
            "Roles page, \"Edit\": tick or untick rights, section by section (Candidates, Documents, Catalog, System). Each section has a \"Select all\" box.",
            "\"View all candidates (all agencies)\" lifts the agency filter: keep it for head office.",
            "Menus and buttons the role has no right to disappear from the interface; the server refuses them too.",
          ],
        },
        {
          title: "Manage users",
          steps: [
            "Users page, \"Add user\": full name, email, temporary password and roles.",
            "Tick \"Force password change on first login\" if needed.",
            "\"Actions\" menu: reset the password, delete or restore the user.",
          ],
        },
      ],
      tips: [
        "admin and worker are system roles: admin has every right and sees every candidate. They can't be renamed, deleted or linked to an agency.",
        "A role still assigned to users can't be deleted.",
        "\"Manage users\" and \"Manage roles\" are sensitive: they let a holder grant themselves other rights, even the admin role.",
      ],
    },
  ],
}

export const WIKI_CONTENT: Record<"fr" | "en", WikiContent> = { fr, en }
