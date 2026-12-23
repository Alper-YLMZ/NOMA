"""Local capability retrieval for constrained models.

Only rank compatible building blocks. The author still selects an architecture
(or rejects the suggestions and writes source) and supplies application data.
"""

import re
import unicodedata


def tokens(text):
    plain = "".join(c for c in unicodedata.normalize("NFKD", text.casefold())
                    if not unicodedata.combining(c))
    return set(re.findall(r"[a-z0-9]+", plain))


def keywords(text):
    return {word.rstrip("s") if len(word)>4 and word not in {"temps", "corps"} else word
            for word in tokens(text)}


# Keep the vocabulary short and task-agnostic. No fixture titles, expected data
# or exact queries. When two unrelated needs compete, the source writer is safer.
INDEX = {
    "vitrine": (
        "galerie gallery portfolio vitrine catalogue showcase collection exposition",
        "création image fiche filtre réalisation oeuvre objet produit détail page accueil contact atelier projet",
    ),
    "registre": (
        "annuaire répertoire registre directory parc matériel équipement bien inventaire asset collection",
        "ajout ajouter modifier archiver référence historique catégorie nom fiche liste recherche filtre",
    ),
    "stock": (
        "stocks inventaire inventory entrepôt marchandise réassort",
        "quantité référence seuil rupture alerte produit article tri catégorie disponible stock item threshold quantity",
    ),
    "suivi": (
        "maintenance entretien interventions inspection opération parc préventif préventive historique suivi",
        "échéance retard tâche durée planning matériel intervention journal équipement technicien archive réparation total",
    ),
    "analyse_csv": (
        "csv délimité séparateur mensuel",
        "vente montant recette revenu dépense amount date somme moyenne période total colonne catégorie devises prix paiement",
    ),
    "calculs": (
        "calculateur calculatrice calculator simulateur modélisation physique mécanique équation",
        "unités formule courbe valeur calcul graphe résultat graphique simulation paramètres exercices pédagogique",
    ),
    "jeu_grille": (
        "jeu game puzzle labyrinthe maze niveau déplacement pas case grille",
        "sortie porte obstacle mur collecte ramasser ramasse objet clé collect diamant balise coup déplacement score trésor niveau",
    ),
    "reservations": (
        "réservation réserver booking agenda créneau planner planning disponibilité",
        "heure conflit chevauchement salle ressource créneau horaire date rendez équipement billet calendrier plage poste bureau jour véhicule court localité terrain agenda",
    ),
}

FORMULAS = {
    "middle-load": "flexion poutre beam flèche",
    "axial": "traction axial axiale compression tensile",
    "projectile": "balistique projectile parabolique trajectoire",
    "ohm": "ohm résistivité",
    "energy": "cinétique kinetic",
    "spring": "ressort spring",
    "speed": "vitesse speed",
    "pressure": "pression pressure",
    "power": "puissance power",
}

INCOMPATIBLE = tokens("react vue angular svelte next django fastapi typescript pygame streamlit rust ruby flutter electron webgl java android swift 3d postgresql mysql mongodb")
TERMS = {k:(keywords(a),keywords(b)) for k,(a,b) in INDEX.items()}


def detected_formulas(task):
    request = keywords(task)
    return [key for key,words in FORMULAS.items() if request & keywords(words)]


def suggestions(task):
    raw = tokens(task)
    if raw & INCOMPATIBLE:
        return []
    request = keywords(task)
    hits = {key:(len(request & primary),len(request & related))
            for key,(primary,related) in TERMS.items()}
    ranked = {}
    for key,(main,other) in hits.items():
        score = 2*main+min(other,6)
        if key == "calculs":
            formulas = detected_formulas(task)
            if not formulas:
                continue
            score += 3*len(formulas)
            main += len(formulas)
        if not main or score < 4:
            continue
        if key == "jeu_grille" and not (
            request & keywords("grille labyrinthe case maze grid plateau")
            and request & keywords("sortie exit collecte diamant objet porte trésor clé ramasse collect ramasser")
        ):
            continue
        if key == "analyse_csv" and not request & keywords("csv délimité séparateur"):
            continue
        if key == "stock" and not request & keywords("stock quantité seuil unité article alerte entrée produit item quantity"):
            continue
        if key == "suivi" and not request & keywords("maintenance entretien intervention réparation tâche équipement"):
            continue
        if key == "vitrine" and request & keywords("contact demande devis formulaire inquiry"):
            key = "vitrine_contact"
        ranked[key] = score
    if "stock" in ranked and "suivi" in ranked:
        ranked["stock_et_suivi"] = ranked["stock"]+ranked["suivi"]
    # Full stacks must never quietly become static pages.
    if raw & {"python","flask","sqlite"}:
        return ["reservations"] if "reservations" in ranked else []
    selected = sorted(ranked,key=lambda key:ranked[key],reverse=True)
    return selected[:3]
