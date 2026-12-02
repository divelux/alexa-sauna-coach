/*
 * Sauna Coach by DIVELUX — Alexa skill (en-US)
 * (c) 2026 DIVELUX Inc. MIT License. https://diveluxsaunahat.com/pages/sauna-tools#alexa
 *
 * Four things, all answered from local data, no network calls:
 *   1. Heater size by room volume (heater.js, the logic of the DIVELUX Sauna Heater Size Calculator)
 *   2. Round length advice (planner.js, the logic of the DIVELUX Sauna Session Planner)
 *   3. Sauna words (glossary.json, from the Sauna Glossary dataset, CC BY 4.0)
 *   4. Fahrenheit and Celsius conversion
 *
 * The skill stores nothing, asks for no permissions and has no purchases.
 */
'use strict';
const Alexa = require('ask-sdk-core');
const heater = require('./heater.js');
const planner = require('./planner.js');
const glossary = require('./glossary.json');

const SKILL = 'Sauna Coach';
const MORE = 'What else would you like to know?';
const REPROMPT = 'You can ask what size heater you need, how long a round should be, what a sauna word means, or to convert a temperature. What would you like?';
const SAFETY = 'Step out whenever you feel dizzy, sick or faint. This is general information, not medical advice.';

// ---------- helpers ----------
function slot(handlerInput, name) {
  const s = Alexa.getSlot(handlerInput.requestEnvelope, name);
  return s || null;
}
function slotValue(handlerInput, name) {
  const s = slot(handlerInput, name);
  return s && s.value !== undefined && s.value !== '?' ? s.value : null;
}
function slotId(handlerInput, name) {
  const s = slot(handlerInput, name);
  if (!s || !s.resolutions || !s.resolutions.resolutionsPerAuthority) return null;
  for (const r of s.resolutions.resolutionsPerAuthority) {
    if (r.status && r.status.code === 'ER_SUCCESS_MATCH' && r.values && r.values.length) return r.values[0].value.id;
  }
  return null;
}
function number(v) {
  if (v === null || v === undefined) return NaN;
  const n = parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : NaN;
}
function fmt(n, digits) {
  const p = Math.pow(10, digits || 0);
  const r = Math.round(n * p) / p;
  return String(r);
}
function esc(s) {
  return String(s).replace(/&/g, 'and').replace(/</g, ' ').replace(/>/g, ' ');
}
function ask(handlerInput, speech, cardTitle, cardText) {
  const rb = handlerInput.responseBuilder.speak(speech + ' ' + MORE).reprompt(REPROMPT);
  if (cardTitle) rb.withSimpleCard(cardTitle, cardText || speech);
  return rb.getResponse();
}

// ---------- 1. heater size ----------
function heaterAnswer(calcVolumeM3, roomText) {
  const kwHigh = calcVolumeM3 * heater.KW_PER_M3;
  const kwLow = heater.m3ToCuft(calcVolumeM3) / heater.CUFT_PER_KW_LOOSE;
  const cuft = heater.m3ToCuft(calcVolumeM3);
  let low = Math.round(kwLow * 2) / 2;   // nearest half kilowatt, as heaters are sold
  let high = Math.round(kwHigh * 2) / 2;
  if (high < low) high = low;
  const speech = roomText + ' That is about ' + fmt(cuft, 0) + ' cubic feet, or ' + fmt(calcVolumeM3, 1) +
    ' cubic meters. By the heater makers\' rule of thumb, an electric heater of about ' + fmt(low, 1) + ' to ' + fmt(high, 1) +
    ' kilowatts fits a well insulated room this size. A glass door, bare stone or tile, or log walls need more power. ' +
    'Always check the size with the heater maker and have a licensed electrician check the circuit.';
  const card = 'Room: ' + fmt(cuft, 0) + ' cu ft (' + fmt(calcVolumeM3, 1) + ' m3)\n' +
    'Electric heater: about ' + fmt(low, 1) + ' to ' + fmt(high, 1) + ' kW (well insulated room)\n' +
    'Rule of thumb: 1 kW per 50 cu ft to 1 kW per m3 (Harvia, HUUM sizing guidance).\n' +
    'Glass, stone or tile: add 1.2 m3 per m2. Log walls: volume x 1.5.\n' +
    'Check with the heater maker and a licensed electrician.';
  return { speech: speech, card: card };
}

const HeaterSizeIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'HeaterSizeIntent';
  },
  handle(handlerInput) {
    const L = number(slotValue(handlerInput, 'length'));
    const W = number(slotValue(handlerInput, 'width'));
    const H = number(slotValue(handlerInput, 'height'));
    if (!(L > 0) || !(W > 0) || !(H > 0)) {
      return ask(handlerInput, 'Tell me the inside length, width and height of the room, for example: my sauna is six by five by seven feet.');
    }
    let unit = slotId(handlerInput, 'unit');
    let guessed = false;
    if (!unit) { unit = H <= 3 ? 'm' : 'ft'; guessed = true; }
    const f = unit === 'm' ? 1 : heater.M_PER_FT;
    const r = heater.calc({ length: L * f, width: W * f, height: H * f, glass: 0, masonry: 0, log: false, heater: 'electric' });
    const said = fmt(L, 1) + ' by ' + fmt(W, 1) + ' by ' + fmt(H, 1) + (unit === 'm' ? ' meters' : ' feet');
    if (!r.ok) {
      return ask(handlerInput, 'Hmm, ' + said + ' is outside what I can size. I cover rooms from 3 to about 19 feet a side, ' +
        'with a ceiling from about 5 and a half to 9 and a half feet. You can also tell me the volume, for example: my sauna is 210 cubic feet.');
    }
    // Same result as r.calcVolumeM3 (no glass, no log walls), without its rounding to 0.1 m3.
    const a = heaterAnswer(L * f * W * f * H * f, 'For a room ' + said + (guessed ? ', and I am assuming ' + (unit === 'm' ? 'meters' : 'feet') + ',' : '') + ':');
    return ask(handlerInput, a.speech, 'Heater size for ' + said, a.card);
  }
};

const HeaterVolumeIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'HeaterVolumeIntent';
  },
  handle(handlerInput) {
    const v = number(slotValue(handlerInput, 'volume'));
    const unit = slotId(handlerInput, 'volumeUnit') || (v > 60 ? 'cuft' : 'm3');
    if (!(v > 0)) {
      return ask(handlerInput, 'Tell me the room volume, for example: my sauna is 210 cubic feet. Or tell me its length, width and height.');
    }
    const m3 = unit === 'm3' ? v : v / heater.CUFT_PER_M3;
    // Same limits as the calculator: 0.9 x 0.9 x 1.7 m up to 6 x 6 x 3 m.
    if (m3 < 0.9 * 0.9 * 1.7 - 1e-9 || m3 > 6 * 6 * 3 + 1e-9) {
      return ask(handlerInput, 'Hmm, ' + fmt(v, 0) + (unit === 'm3' ? ' cubic meters' : ' cubic feet') +
        ' is outside what I can size. I cover rooms from about 50 to 3800 cubic feet.');
    }
    const a = heaterAnswer(m3, 'For ' + fmt(v, 1) + (unit === 'm3' ? ' cubic meters' : ' cubic feet') + ':');
    return ask(handlerInput, a.speech, 'Heater size for ' + fmt(v, 1) + (unit === 'm3' ? ' m3' : ' cu ft'), a.card);
  }
};

// ---------- 2. round length ----------
const TYPE_SPOKEN = { dry: 'a dry Finnish sauna', loyly: 'a Finnish sauna with steam', banya: 'a Russian banya', steam: 'a steam room', infrared: 'an infrared sauna' };
const LEVEL_SPOKEN = { 'new': 'someone new to the sauna', regular: 'a regular bather', seasoned: 'a seasoned bather' };
const BENCH = { lower: ' Sit on the lower bench, where it is cooler.', upper: ' The upper bench is hottest; move down whenever you like.', either: ' Either bench is fine; the lower one is cooler.' };

const RoundAdviceIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'RoundAdviceIntent';
  },
  handle(handlerInput) {
    const level = slotId(handlerInput, 'level');
    const type = slotId(handlerInput, 'saunaType') || 'dry';
    if (!level) {
      const attrs = handlerInput.attributesManager.getSessionAttributes();
      attrs.pendingType = type;
      handlerInput.attributesManager.setSessionAttributes(attrs);
      return handlerInput.responseBuilder
        .speak('Sure. Are you new to the sauna, a regular, or a seasoned bather?')
        .reprompt('Say beginner, regular, or seasoned.')
        .addElicitSlotDirective('level', {
          name: 'RoundAdviceIntent', confirmationStatus: 'NONE',
          slots: { level: { name: 'level', confirmationStatus: 'NONE' }, saunaType: { name: 'saunaType', value: type, confirmationStatus: 'NONE' } }
        })
        .getResponse();
    }
    const p = planner.plan({ type: type, level: level, total: 90 });
    const t = planner.TYPES[type];
    const u = p.input.unit === 'c' ? 'Celsius' : 'Fahrenheit';
    let speech = 'For ' + LEVEL_SPOKEN[level] + ' in ' + TYPE_SPOKEN[type] + ' at about ' + p.input.temp + ' degrees ' + u + ', ' +
      'plan ' + (p.rounds === 1 ? 'one round' : p.rounds + ' rounds') + ' of about ' + p.roundMin + ' minutes';
    if (p.rounds > 1) speech += ', with ' + p.restMin + ' minutes of cooling off between rounds';
    speech += ', then a ' + p.coolMin + ' minute cool-down. Drink about ' + p.water.glasses + ' glasses of water over the session.';
    if (p.bench) speech += BENCH[p.bench];
    if (type === 'loyly' || type === 'banya') speech += ' Steam makes the same reading feel hotter, so step out early after a big ladle.';
    if (type === 'steam') speech += ' In saturated air sweat cannot cool you, so leave early if it feels like work.';
    speech += ' To time a round, leave this skill and say: Alexa, set a timer for ' + p.roundMin + ' minutes. ' + SAFETY;
    const card = t.label + ', ' + LEVEL_SPOKEN[level] + ', about ' + p.input.temp + ' ' + (p.input.unit === 'c' ? 'C' : 'F') + '\n' +
      'Rounds: ' + p.rounds + ' x ' + p.roundMin + ' min' + (p.rounds > 1 ? ', ' + p.restMin + ' min cooling off between' : '') + '\n' +
      'Final cool-down: ' + p.coolMin + ' min. Water: about ' + p.water.glasses + ' glasses.\n' +
      'Timer: "Alexa, set a timer for ' + p.roundMin + ' minutes."\n' + SAFETY;
    return ask(handlerInput, speech, 'Sauna rounds', card);
  }
};

// ---------- 3. glossary ----------
const NON_LATIN = /[^\u0000-\u024F\u2010-\u203A\u00B0]/;
function sayable(s) {
  return String(s).replace(/\s*[^\u0000-\u024F\u2010-\u203A\u00B0\s]+/g, '').replace(/\s+([,.;:])/g, '$1').trim();
}
function findTerm(handlerInput) {
  const id = slotId(handlerInput, 'term');
  if (id && glossary.terms[id]) return glossary.terms[id];
  const raw = slotValue(handlerInput, 'term');
  if (!raw) return null;
  const key = String(raw).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]+/g, ' ').trim().replace(/\s+/g, '_');
  return glossary.terms[key] || null;
}

const GlossaryIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'GlossaryIntent';
  },
  handle(handlerInput) {
    const rows = findTerm(handlerInput);
    const heard = slotValue(handlerInput, 'term');
    if (!rows) {
      return ask(handlerInput, (heard ? 'Sorry, I don\'t have ' + esc(heard) + ' in my sauna glossary yet. ' : 'Which sauna word would you like? ') +
        'Try words like loyly, vihta, kiuas, banya, hammam or aufguss.');
    }
    const parts = rows.slice(0, 2).map(function (r) {
      // Speech stays in Latin script (en-US voice); notes that quote other scripts go to the card only.
      const notes = r.notes && !NON_LATIN.test(r.notes) ? ' ' + esc(r.notes) : '';
      return esc(sayable(r.spoken)) + ', a ' + esc(r.language) + ' word: ' + esc(sayable(r.meaning)).replace(/\.?$/, '.') + notes;
    });
    const card = rows.map(function (r) { return r.term + ' (' + r.language + '): ' + r.meaning + (r.notes ? ' ' + r.notes : ''); }).join('\n') +
      '\nSource: Sauna Glossary by DIVELUX, CC BY 4.0.';
    return ask(handlerInput, parts.join(' Also, '), 'Sauna word: ' + rows[0].term, card);
  }
};

// ---------- 4. temperature ----------
const ConvertTemperatureIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'ConvertTemperatureIntent';
  },
  handle(handlerInput) {
    const d = number(slotValue(handlerInput, 'degrees'));
    let from = slotId(handlerInput, 'fromUnit');
    const to = slotId(handlerInput, 'toUnit');
    if (!from && to) from = to === 'c' ? 'f' : 'c';
    if (isNaN(d) || !from) {
      return ask(handlerInput, 'Tell me a temperature and its scale, for example: convert 175 degrees Fahrenheit, or what is 80 Celsius in Fahrenheit.');
    }
    let speech, card;
    if (from === 'f') {
      const c = (d - 32) * 5 / 9;
      speech = fmt(d, 1) + ' degrees Fahrenheit is ' + fmt(c, 0) + ' degrees Celsius.';
      card = fmt(d, 1) + ' F = ' + fmt(c, 1) + ' C';
    } else {
      const f = d * 9 / 5 + 32;
      speech = fmt(d, 1) + ' degrees Celsius is ' + fmt(f, 0) + ' degrees Fahrenheit.';
      card = fmt(d, 1) + ' C = ' + fmt(f, 1) + ' F';
    }
    return ask(handlerInput, speech, 'Temperature', card);
  }
};

// ---------- built-ins ----------
const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
  },
  handle(handlerInput) {
    const speech = 'Welcome to ' + SKILL + ' by DIVELUX. I can size a sauna heater for your room, suggest how long a round should be, ' +
      'explain sauna words like loyly or vihta, and convert Fahrenheit and Celsius. What would you like?';
    return handlerInput.responseBuilder.speak(speech).reprompt(REPROMPT).getResponse();
  }
};

const HelpIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent';
  },
  handle(handlerInput) {
    const speech = 'Here is what you can ask. For a heater, say: my sauna is six by five by seven feet, or: my sauna is 210 cubic feet. ' +
      'For rounds, say: how long should a beginner stay in the sauna. For a word, say: what does loyly mean. ' +
      'For temperature, say: convert 175 degrees Fahrenheit. What would you like?';
    return handlerInput.responseBuilder.speak(speech).reprompt(REPROMPT).getResponse();
  }
};

const YesIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.YesIntent';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.speak('Okay. ' + REPROMPT).reprompt(REPROMPT).getResponse();
  }
};

const CancelAndStopIntentHandler = {
  canHandle(handlerInput) {
    if (Alexa.getRequestType(handlerInput.requestEnvelope) !== 'IntentRequest') return false;
    const n = Alexa.getIntentName(handlerInput.requestEnvelope);
    return n === 'AMAZON.CancelIntent' || n === 'AMAZON.StopIntent' || n === 'AMAZON.NoIntent';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.speak('Enjoy your sauna. Goodbye!').withShouldEndSession(true).getResponse();
  }
};

const NavigateHomeIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.NavigateHomeIntent';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.speak(REPROMPT).reprompt(REPROMPT).getResponse();
  }
};

const FallbackIntentHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.speak('Sorry, I can\'t help with that. ' + REPROMPT).reprompt(REPROMPT).getResponse();
  }
};

const SessionEndedRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.getResponse();
  }
};

const ErrorHandler = {
  canHandle() { return true; },
  handle(handlerInput, error) {
    console.log('Error: ' + (error && error.message));
    return handlerInput.responseBuilder
      .speak('Sorry, something went wrong on my side. Please try again. ' + REPROMPT)
      .reprompt(REPROMPT).getResponse();
  }
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    HeaterSizeIntentHandler,
    HeaterVolumeIntentHandler,
    RoundAdviceIntentHandler,
    GlossaryIntentHandler,
    ConvertTemperatureIntentHandler,
    HelpIntentHandler,
    YesIntentHandler,
    CancelAndStopIntentHandler,
    NavigateHomeIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler)
  .addErrorHandlers(ErrorHandler)
  .withCustomUserAgent('divelux/sauna-coach/v1.0')
  .lambda();
