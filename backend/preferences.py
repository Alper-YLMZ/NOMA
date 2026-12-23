"""Merge validated local settings without erasing settings owned by other pages."""

PROFILE_LIMITS = {
    "name": 60,
    "age": 3,
    "context": 400,
    "occupation": 160,
    "interests": 400,
    "goals": 400,
    "instructions": 2000,
    "communication": 200,
    "expertise": 200,
}


def merge_preferences(current, changes):
    if not isinstance(changes, dict):
        raise ValueError("Préférences invalides.")
    result = dict(current or {})
    choices = {
        "theme": ("violet", "system", "natural", "dark", "latte", "horizon", "twilight", "iris", "graphite", "aurora", "kyoto", "sahara", "tropical", "lagoon", "ember", "sakura"),
        "logo_style": ("adaptive", "original", "monochrome"),
        "density": ("comfortable", "compact"),
        "text_size": ("small", "normal", "large"),
        "motion": ("system", "reduced", "off"),
    }
    for key, allowed in choices.items():
        if key in changes:
            if changes[key] not in allowed:
                raise ValueError(f"Valeur incorrecte : {key}.")
            result[key] = changes[key]
    for key, lower, upper in (("density_percent", 0, 100), ("response_px", 14, 24)):
        if key in changes:
            if type(changes[key]) is not int or not lower <= changes[key] <= upper:
                raise ValueError(f"Valeur incorrecte : {key}.")
            result[key] = changes[key]
    if "preload" in changes:
        if type(changes["preload"]) is not bool:
            raise ValueError("Préchargement invalide.")
        result["preload"] = changes["preload"]
    result["onboarded"] = True
    return result


def sanitize_profile(profile):
    if not isinstance(profile, dict):
        raise ValueError("Profil invalide.")
    result = {
        key: str(profile.get(key, ""))[:limit].strip() for key, limit in PROFILE_LIMITS.items()
    }
    age = result["age"]
    if age and (not age.isdigit() or not 1 <= int(age) <= 120):
        raise ValueError("L’âge doit être compris entre 1 et 120 ans, ou rester vide.")
    enabled = profile.get("enabled", True)
    if type(enabled) is not bool:
        raise ValueError("Activation du profil invalide.")
    result["enabled"] = enabled
    return result
