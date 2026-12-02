# Sauna Coach by DIVELUX — Alexa skill (en-US)

A free custom Alexa skill: heater size by room volume (the method of the DIVELUX Sauna Heater Size Calculator, `lambda/heater.js`), round length advice (Sauna Session Planner logic, `lambda/planner.js`), sauna words from the Sauna Glossary (`lambda/glossary.json`, CC BY 4.0) and Fahrenheit/Celsius conversion. No permissions, no account linking, no purchases, no personal data, nothing stored.

Layout follows an Alexa-hosted (Node.js) skill:

```
skill-package/skill.json                              manifest (listing text, privacy URLs)
skill-package/interactionModels/custom/en-US.json     interaction model (built by build_model.py)
skill-package/assets/en-US_{small,large}Icon.png      108 and 512 px icons (icon.svg)
lambda/index.js, heater.js, planner.js, glossary.json, package.json
test/test.js                                          offline tests with real request envelopes
```

```sh
python3 build_model.py      # regenerate the model and lambda/glossary.json from ../sauna-glossary
(cd lambda && npm install) && node test/test.js
```

Privacy policy: https://diveluxsaunahat.com/pages/sauna-tools#alexa-privacy — Terms of use: https://diveluxsaunahat.com/pages/sauna-tools#alexa-terms

## Deploying (Alexa developer console)

1. Console → Create Skill → name "Sauna Coach by DIVELUX", en-US, Other → Custom → Alexa-hosted (Node.js), US East.
2. Build → Interaction Model → JSON Editor: paste `en-US.json`, Save, Build.
3. Code tab: replace `index.js`, add `heater.js`, `planner.js`, `glossary.json`, replace `package.json`; Deploy.
4. Test tab → Development; run the phrases from `testingInstructions` in skill.json.
5. Distribution: copy text from skill.json (summary, description, examples, keywords, category Education & Reference, icons, privacy/terms URLs, US only); Privacy & Compliance: no purchases, no personal info, not child-directed, no ads, export compliant.
6. Certification → Validation → Functional test → Submit for review.

MIT License (code). Made by DIVELUX, https://diveluxsaunahat.com
