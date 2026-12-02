#!/usr/bin/env python3
"""Build the en-US interaction model and lambda/glossary.json for Sauna Coach by DIVELUX.

Glossary terms come unchanged from the Sauna Glossary dataset (CC BY 4.0, DIVELUX):
../sauna-glossary/sauna_glossary.json. Run: python3 build_model.py
"""
import json, os, re, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
GLOSSARY = os.path.join(HERE, '..', 'sauna-glossary', 'sauna_glossary.json')


def fold(s):
    """Spoken form: transliteration or the term without accents, lower case, letters and spaces only."""
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.replace('ı', 'i').replace('ß', 'ss').replace('ø', 'o').replace('æ', 'ae').replace('ð', 'd').replace('þ', 'th')
    s = re.sub(r"[^A-Za-z ]+", ' ', s).lower()
    return re.sub(r'\s+', ' ', s).strip()


def english_name(meaning):
    """Short English name, when the meaning starts with one: 'Smoke sauna: heated by ...' -> 'smoke sauna'."""
    head = re.split(r'[:,;(]', meaning)[0].strip().strip("'")
    head = re.sub(r"^'|'$", '', head)
    words = head.split()
    if 1 <= len(words) <= 3:
        return fold(head)
    return None


def main():
    terms = json.load(open(GLOSSARY, encoding='utf-8'))
    by_key = {}      # spoken key -> list of glossary rows
    for t in terms:
        spoken = fold(t['transliteration'] or t['term'])
        if not spoken:
            continue
        by_key.setdefault(spoken, []).append(t)

    # English short names as extra synonyms, only when they point to exactly one key.
    eng = {}
    for key, rows in by_key.items():
        for r in rows:
            e = english_name(r['meaning_en'])
            if e and e not in by_key and e not in ('sauna',):
                eng.setdefault(e, set()).add(key)
    synonyms = {}
    for e, keys in eng.items():
        if len(keys) == 1:
            synonyms.setdefault(next(iter(keys)), []).append(e)

    values = []
    for key in sorted(by_key):
        syn = sorted(set(synonyms.get(key, [])))
        raw = sorted({fold(r['term']) for r in by_key[key]} - {key, ''})
        syn = sorted(set(syn + raw))
        v = {'id': re.sub(r'[^a-z0-9]+', '_', key), 'name': {'value': key}}
        if syn:
            v['name']['synonyms'] = syn
        values.append(v)

    glossary = {}
    for key, rows in by_key.items():
        glossary[re.sub(r'[^a-z0-9]+', '_', key)] = [
            {'term': r['term'], 'spoken': key, 'language': r['language'], 'meaning': r['meaning_en'],
             'tradition': r['tradition'], 'notes': r['notes']} for r in rows]
    json.dump({'source': 'Sauna Glossary 1.0, DIVELUX, CC BY 4.0, https://github.com/divelux/sauna-glossary',
               'terms': glossary}, open(os.path.join(HERE, 'lambda', 'glossary.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)

    model = {
        'interactionModel': {
            'languageModel': {
                'invocationName': 'sauna coach',
                'intents': [
                    {'name': 'AMAZON.CancelIntent', 'samples': []},
                    {'name': 'AMAZON.HelpIntent', 'samples': []},
                    {'name': 'AMAZON.StopIntent', 'samples': []},
                    {'name': 'AMAZON.NavigateHomeIntent', 'samples': []},
                    {'name': 'AMAZON.FallbackIntent', 'samples': []},
                    {'name': 'AMAZON.YesIntent', 'samples': []},
                    {'name': 'AMAZON.NoIntent', 'samples': []},
                    {
                        'name': 'HeaterSizeIntent',
                        'slots': [
                            {'name': 'length', 'type': 'AMAZON.NUMBER', 'samples': ['{length}', '{length} {unit}', 'it is {length} {unit} long', '{length} {unit} long']},
                            {'name': 'width', 'type': 'AMAZON.NUMBER', 'samples': ['{width}', '{width} {unit}', 'it is {width} {unit} wide', '{width} {unit} wide']},
                            {'name': 'height', 'type': 'AMAZON.NUMBER', 'samples': ['{height}', '{height} {unit}', 'it is {height} {unit} high', '{height} {unit} tall', 'the ceiling is {height} {unit}']},
                            {'name': 'unit', 'type': 'LengthUnit'},
                        ],
                        'samples': [
                            'what size heater do I need',
                            'what size heater do I need for my sauna',
                            'how big a heater do I need',
                            'size a heater',
                            'size my sauna heater',
                            'heater size',
                            'how many kilowatts do I need',
                            'how much heater power do I need',
                            'heater size for a {length} by {width} by {height} {unit} sauna',
                            'heater size for a {length} by {width} by {height} sauna',
                            'my sauna is {length} by {width} by {height} {unit}',
                            'my sauna is {length} by {width} by {height}',
                            'my sauna is {length} by {width} {unit} and {height} {unit} high',
                            'my sauna is {length} by {width} {unit}',
                            'what heater do I need for a {length} by {width} {unit} sauna',
                            'what size heater for a {length} by {width} by {height} {unit} room',
                            'what size heater I need for {length} by {width} by {height} {unit}',
                            'what size heater I need for {length} by {width} by {height}',
                            'what size heater do I need for {length} by {width} by {height} {unit}',
                            'what size heater do I need for a {length} by {width} by {height} {unit} sauna',
                            'what size heater I need for a {length} by {width} by {height} {unit} sauna',
                            'what size heater for {length} by {width} by {height} {unit}',
                            'how big a heater for {length} by {width} by {height} {unit}',
                        ],
                    },
                    {
                        'name': 'HeaterVolumeIntent',
                        'slots': [
                            {'name': 'volume', 'type': 'AMAZON.NUMBER'},
                            {'name': 'volumeUnit', 'type': 'VolumeUnit'},
                        ],
                        'samples': [
                            'my sauna is {volume} {volumeUnit}',
                            'heater size for {volume} {volumeUnit}',
                            'what size heater for {volume} {volumeUnit}',
                            'what size heater do I need for {volume} {volumeUnit}',
                            'how many kilowatts for {volume} {volumeUnit}',
                            'the room is {volume} {volumeUnit}',
                            '{volume} {volumeUnit}',
                        ],
                    },
                    {
                        'name': 'RoundAdviceIntent',
                        'slots': [
                            {'name': 'level', 'type': 'ExperienceLevel', 'samples': ['{level}', 'I am a {level}', 'I am {level}', 'I\'m a {level}']},
                            {'name': 'saunaType', 'type': 'SaunaType'},
                        ],
                        'samples': [
                            'how long should a round be',
                            'how long should I stay in',
                            'how long should I stay in the sauna',
                            'how long is a sauna round',
                            'round timer',
                            'time a round',
                            'plan a session',
                            'plan my sauna session',
                            'how many rounds should I do',
                            'how long should I stay in the {saunaType}',
                            'how long is a round in a {saunaType}',
                            'how long should a {level} stay in the sauna',
                            'I am a {level}',
                            'I am {level}',
                            'plan a session for a {level}',
                            'round timer for a {level}',
                            'how long should a {level} stay in the {saunaType}',
                            'plan a {saunaType} session',
                        ],
                    },
                    {
                        'name': 'GlossaryIntent',
                        'slots': [{'name': 'term', 'type': 'GlossaryTerm'}],
                        'samples': [
                            'what does {term} mean',
                            'what is {term}',
                            'what is a {term}',
                            'what is the {term}',
                            'define {term}',
                            'meaning of {term}',
                            'what is the meaning of {term}',
                            'tell me about {term}',
                            'explain {term}',
                            'look up {term}',
                            'sauna word {term}',
                        ],
                    },
                    {
                        'name': 'ConvertTemperatureIntent',
                        'slots': [
                            {'name': 'degrees', 'type': 'AMAZON.NUMBER'},
                            {'name': 'fromUnit', 'type': 'TemperatureUnit'},
                            {'name': 'toUnit', 'type': 'TemperatureUnit'},
                        ],
                        'samples': [
                            'convert {degrees} degrees {fromUnit}',
                            'convert {degrees} {fromUnit}',
                            'convert {degrees} degrees {fromUnit} to {toUnit}',
                            'convert {degrees} {fromUnit} to {toUnit}',
                            'what is {degrees} degrees {fromUnit} in {toUnit}',
                            'what is {degrees} {fromUnit} in {toUnit}',
                            'what is {degrees} degrees {fromUnit}',
                            'how much is {degrees} degrees {fromUnit}',
                            '{degrees} degrees {fromUnit} in {toUnit}',
                            '{degrees} degrees {fromUnit}',
                            'convert a temperature',
                            'convert temperature',
                        ],
                    },
                ],
                'types': [
                    {'name': 'LengthUnit', 'values': [
                        {'id': 'ft', 'name': {'value': 'feet', 'synonyms': ['foot', 'ft']}},
                        {'id': 'm', 'name': {'value': 'meters', 'synonyms': ['meter', 'metres', 'metre', 'm']}},
                    ]},
                    {'name': 'VolumeUnit', 'values': [
                        {'id': 'cuft', 'name': {'value': 'cubic feet', 'synonyms': ['cubic foot', 'cu ft', 'cubic ft']}},
                        {'id': 'm3', 'name': {'value': 'cubic meters', 'synonyms': ['cubic meter', 'cubic metres', 'cubic metre']}},
                    ]},
                    {'name': 'TemperatureUnit', 'values': [
                        {'id': 'f', 'name': {'value': 'fahrenheit', 'synonyms': ['degrees fahrenheit', 'f']}},
                        {'id': 'c', 'name': {'value': 'celsius', 'synonyms': ['centigrade', 'degrees celsius', 'c']}},
                    ]},
                    {'name': 'ExperienceLevel', 'values': [
                        {'id': 'new', 'name': {'value': 'beginner', 'synonyms': ['new', 'first timer', 'first time', 'newbie', 'new to sauna', 'novice', 'beginners']}},
                        {'id': 'regular', 'name': {'value': 'regular', 'synonyms': ['regular bather', 'intermediate', 'a few times a month', 'occasional']}},
                        {'id': 'seasoned', 'name': {'value': 'seasoned', 'synonyms': ['experienced', 'expert', 'veteran', 'advanced', 'seasoned bather', 'every week']}},
                    ]},
                    {'name': 'SaunaType', 'values': [
                        {'id': 'dry', 'name': {'value': 'dry sauna', 'synonyms': ['sauna', 'finnish sauna', 'traditional sauna', 'dry', 'electric sauna', 'wood sauna']}},
                        {'id': 'loyly', 'name': {'value': 'sauna with steam', 'synonyms': ['loyly', 'finnish sauna with loyly', 'sauna with water on the stones', 'wet sauna']}},
                        {'id': 'banya', 'name': {'value': 'banya', 'synonyms': ['russian banya', 'russian sauna', 'bathhouse']}},
                        {'id': 'steam', 'name': {'value': 'steam room', 'synonyms': ['hammam', 'turkish bath', 'steam bath', 'steam']}},
                        {'id': 'infrared', 'name': {'value': 'infrared sauna', 'synonyms': ['infrared', 'infrared cabin', 'far infrared sauna']}},
                    ]},
                    {'name': 'GlossaryTerm', 'values': values},
                ],
            },
            'dialog': {
                'intents': [{
                    'name': 'RoundAdviceIntent',
                    'delegationStrategy': 'SKILL_RESPONSE',
                    'confirmationRequired': False,
                    'prompts': {},
                    'slots': [
                        {'name': 'level', 'type': 'ExperienceLevel', 'confirmationRequired': False, 'elicitationRequired': False, 'prompts': {}},
                        {'name': 'saunaType', 'type': 'SaunaType', 'confirmationRequired': False, 'elicitationRequired': False, 'prompts': {}},
                    ],
                }, {
                    'name': 'HeaterSizeIntent',
                    'confirmationRequired': False,
                    'prompts': {},
                    'slots': [
                        {'name': 'length', 'type': 'AMAZON.NUMBER', 'confirmationRequired': False, 'elicitationRequired': True,
                         'prompts': {'elicitation': 'Elicit.Slot.Heater.length'}},
                        {'name': 'width', 'type': 'AMAZON.NUMBER', 'confirmationRequired': False, 'elicitationRequired': True,
                         'prompts': {'elicitation': 'Elicit.Slot.Heater.width'}},
                        {'name': 'height', 'type': 'AMAZON.NUMBER', 'confirmationRequired': False, 'elicitationRequired': True,
                         'prompts': {'elicitation': 'Elicit.Slot.Heater.height'}},
                        {'name': 'unit', 'type': 'LengthUnit', 'confirmationRequired': False, 'elicitationRequired': False, 'prompts': {}},
                    ],
                }],
                'delegationStrategy': 'ALWAYS',
            },
            'prompts': [
                {'id': 'Elicit.Slot.Heater.length', 'variations': [
                    {'type': 'PlainText', 'value': 'How long is the room inside, in feet? For example, say six feet. You can also say meters.'}]},
                {'id': 'Elicit.Slot.Heater.width', 'variations': [
                    {'type': 'PlainText', 'value': 'And how wide is it?'}]},
                {'id': 'Elicit.Slot.Heater.height', 'variations': [
                    {'type': 'PlainText', 'value': 'And how high is the ceiling?'}]},
            ],
        }
    }
    path = os.path.join(HERE, 'skill-package', 'interactionModels', 'custom', 'en-US.json')
    json.dump(model, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('terms', len(terms), 'slot values', len(values), 'english synonyms', sum(len(v) for v in synonyms.values()))


if __name__ == '__main__':
    main()
