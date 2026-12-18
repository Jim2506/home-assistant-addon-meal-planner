"""Suggestions of probably identical ingredient names (decision 0023)."""
import pytest

from app.similar import same_ingredient, suggestions


@pytest.mark.parametrize("a, b", [
    ("Zwiebel", "Zwiebeln"), ("Tomate", "Tomaten"), ("Karotte", "Karotten"), ("Erbse", "Erbsen"),
    ("Schmelzkäse", "Schmelzkäse light"), ("Zwiebel", "Zwiebeln rot"), ("Mehl", "Mehl (Type 405)"),
    ("Knoblauch", "Knoblauchzehen"), ("Knoblauch", "Knoblauchzehe"), ("Zimt", "Zimtstange"),
    ("Lorbeerblatt", "Lorbeerblätter"), ("Thymian", "Thymianzweige"),
    ("Paprika", "Paprikia"), ("Frühlingszwiebel", "Frühlingszwiebeln"),
])
def test_same(a, b):
    assert same_ingredient(a, b) and same_ingredient(b, a)


@pytest.mark.parametrize("a, b", [
    ("Kartoffel", "Kartoffelmehl"), ("Tomaten", "Tomatenmark"), ("Zucker", "Puderzucker"), ("Milch", "Kokosmilch"),
    ("Weißwein", "Rotwein"), ("Ei", "Eis"), ("Reis", "Mais"), ("Salz", "Salz"), ("Tomatenmark", "Tomatensaft"),
    ("Brühwürfel", "Brühe"),
])
def test_different(a, b):
    assert not same_ingredient(a, b) and not same_ingredient(b, a)


def test_groups_with_most_used_name_as_target():
    groups = suggestions([
        {"name": "Zwiebeln", "recipes": 2}, {"name": "Zwiebel", "recipes": 5}, {"name": "Zwiebeln rot", "recipes": 1},
        {"name": "Knoblauchzehen", "recipes": 3}, {"name": "Knoblauch", "recipes": 3},
        {"name": "Salz", "recipes": 9},
    ])
    assert groups == [
        {"names": ["Zwiebel", "Zwiebeln", "Zwiebeln rot"], "target": "Zwiebel"},
        {"names": ["Knoblauch", "Knoblauchzehen"], "target": "Knoblauch"},  # tie: shorter name
    ]


@pytest.mark.parametrize("a, b", [
    ("Möhre", "Karotte"), ("Möhren", "Karotten"), ("Karotte", "Mohrrübe"), ("Frühlingszwiebeln", "Lauchzwiebeln"),
    ("Hackfleisch", "Gehacktes"), ("Quark", "Topfen"), ("Speisestärke", "Maizena"),
])
def test_synonyms(a, b):
    assert same_ingredient(a, b) and same_ingredient(b, a)


def test_synonyms_are_suggested_as_one_group():
    groups = suggestions([{"name": "Karotten", "recipes": 4}, {"name": "Möhre", "recipes": 1}, {"name": "Zwiebel", "recipes": 2}])
    assert groups == [{"names": ["Karotten", "Möhre"], "target": "Karotten"}]
