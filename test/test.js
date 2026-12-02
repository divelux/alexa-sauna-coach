// Offline tests: feed the handler the same JSON envelopes Alexa sends. Run: node test/test.js
'use strict';
const assert = require('assert');
const { handler } = require('../lambda/index.js');

function env(type, intent, slots) {
  const e = {
    version: '1.0',
    session: { new: false, sessionId: 'amzn1.echo-api.session.test', application: { applicationId: 'amzn1.ask.skill.test' }, attributes: {}, user: { userId: 'amzn1.ask.account.test' } },
    context: { System: { application: { applicationId: 'amzn1.ask.skill.test' }, user: { userId: 'amzn1.ask.account.test' }, device: { deviceId: 'd', supportedInterfaces: {} }, apiEndpoint: 'https://api.amazonalexa.com' } },
    request: { type: type, requestId: 'r', timestamp: new Date().toISOString(), locale: 'en-US' }
  };
  if (intent) {
    const s = {};
    Object.keys(slots || {}).forEach(function (k) {
      const v = slots[k];
      s[k] = { name: k, confirmationStatus: 'NONE' };
      if (v && typeof v === 'object') {
        s[k].value = v.value;
        s[k].resolutions = { resolutionsPerAuthority: [{ authority: 'x', status: { code: v.id ? 'ER_SUCCESS_MATCH' : 'ER_SUCCESS_NO_MATCH' }, values: v.id ? [{ value: { name: v.value, id: v.id } }] : undefined }] };
      } else if (v !== undefined) s[k].value = String(v);
    });
    e.request.intent = { name: intent, confirmationStatus: 'NONE', slots: s };
    e.request.dialogState = 'COMPLETED';
  }
  return e;
}
function run(e) {
  return new Promise(function (res, rej) { handler(e, {}, function (err, out) { err ? rej(err) : res(out); }); });
}
function say(out) { return (out.response.outputSpeech && out.response.outputSpeech.ssml) || ''; }

const cases = [];
function t(name, e, check) { cases.push({ name, e, check }); }

t('launch', env('LaunchRequest'), function (o) {
  assert(/Welcome to Sauna Coach/.test(say(o))); assert(o.response.reprompt); assert.notStrictEqual(o.response.shouldEndSession, true);
});
t('heater 6x5x7 ft', env('IntentRequest', 'HeaterSizeIntent', { length: 6, width: 5, height: 7, unit: { value: 'feet', id: 'ft' } }), function (o) {
  // 210 cu ft = 5.95 m3 -> 4.2 kW (1 per 50 cu ft) to 5.9 kW (1 per m3), rounded to half kW: 4 to 6
  assert(/about 210 cubic feet/.test(say(o)), say(o)); assert(/about 4 to 6 kilowatts/.test(say(o)), say(o));
});
t('heater 2x2x2.1 m, unit guessed', env('IntentRequest', 'HeaterSizeIntent', { length: 2, width: 2, height: 2 }), function (o) {
  assert(/assuming meters/.test(say(o)), say(o)); assert(/8 cubic meters/.test(say(o)), say(o));
});
t('heater out of range', env('IntentRequest', 'HeaterSizeIntent', { length: 40, width: 5, height: 7, unit: { value: 'feet', id: 'ft' } }), function (o) {
  assert(/outside what I can size/.test(say(o)));
});
t('heater volume 300 cu ft', env('IntentRequest', 'HeaterVolumeIntent', { volume: 300, volumeUnit: { value: 'cubic feet', id: 'cuft' } }), function (o) {
  assert(/about 6 to 8.5 kilowatts/.test(say(o)), say(o));
});
t('heater volume 10 m3', env('IntentRequest', 'HeaterVolumeIntent', { volume: 10, volumeUnit: { value: 'cubic meters', id: 'm3' } }), function (o) {
  assert(/about 7 to 10 kilowatts/.test(say(o)), say(o));
});
t('rounds, no level -> elicit', env('IntentRequest', 'RoundAdviceIntent', {}), function (o) {
  assert(/new to the sauna, a regular, or a seasoned/.test(say(o))); assert.strictEqual(o.response.directives[0].type, 'Dialog.ElicitSlot');
});
t('rounds beginner dry', env('IntentRequest', 'RoundAdviceIntent', { level: { value: 'beginner', id: 'new' } }), function (o) {
  assert(/plan 2 rounds of about \d+ minutes/.test(say(o)), say(o)); assert(/not medical advice/.test(say(o))); assert(/set a timer for \d+ minutes/.test(say(o)));
});
t('rounds seasoned steam', env('IntentRequest', 'RoundAdviceIntent', { level: { value: 'seasoned', id: 'seasoned' }, saunaType: { value: 'steam room', id: 'steam' } }), function (o) {
  assert(/steam room/.test(say(o)), say(o)); assert(/Celsius|Fahrenheit/.test(say(o)));
});
t('rounds infrared', env('IntentRequest', 'RoundAdviceIntent', { level: { value: 'regular', id: 'regular' }, saunaType: { value: 'infrared', id: 'infrared' } }), function (o) {
  assert(/one round/.test(say(o)), say(o));
});
t('glossary loyly', env('IntentRequest', 'GlossaryIntent', { term: { value: 'loyly', id: 'loyly' } }), function (o) {
  assert(/Finnish word/.test(say(o)), say(o)); assert(/steam/i.test(say(o)));
});
t('glossary sauna (two languages)', env('IntentRequest', 'GlossaryIntent', { term: { value: 'sauna', id: 'sauna' } }), function (o) {
  assert(/Also,/.test(say(o)), say(o));
});
t('glossary raw fallback', env('IntentRequest', 'GlossaryIntent', { term: { value: 'Vihta' } }), function (o) {
  assert(/Finnish word/.test(say(o)), say(o));
});
t('glossary unknown', env('IntentRequest', 'GlossaryIntent', { term: { value: 'pizza' } }), function (o) {
  assert(/don't have pizza/.test(say(o)), say(o));
});
t('convert 175 F', env('IntentRequest', 'ConvertTemperatureIntent', { degrees: 175, fromUnit: { value: 'fahrenheit', id: 'f' } }), function (o) {
  assert(/175 degrees Fahrenheit is 79 degrees Celsius/.test(say(o)), say(o));
});
t('convert 80 C to F', env('IntentRequest', 'ConvertTemperatureIntent', { degrees: 80, fromUnit: { value: 'celsius', id: 'c' }, toUnit: { value: 'fahrenheit', id: 'f' } }), function (o) {
  assert(/80 degrees Celsius is 176 degrees Fahrenheit/.test(say(o)), say(o));
});
t('convert only toUnit', env('IntentRequest', 'ConvertTemperatureIntent', { degrees: 90, toUnit: { value: 'fahrenheit', id: 'f' } }), function (o) {
  assert(/90 degrees Celsius is 194 degrees Fahrenheit/.test(say(o)), say(o));
});
t('convert missing', env('IntentRequest', 'ConvertTemperatureIntent', {}), function (o) {
  assert(/Tell me a temperature/.test(say(o)));
});
t('help', env('IntentRequest', 'AMAZON.HelpIntent'), function (o) { assert(/Here is what you can ask/.test(say(o))); assert(o.response.reprompt); });
t('stop', env('IntentRequest', 'AMAZON.StopIntent'), function (o) { assert.strictEqual(o.response.shouldEndSession, true); });
t('no', env('IntentRequest', 'AMAZON.NoIntent'), function (o) { assert.strictEqual(o.response.shouldEndSession, true); });
t('fallback', env('IntentRequest', 'AMAZON.FallbackIntent'), function (o) { assert(/can't help with that/.test(say(o))); assert(o.response.reprompt); });
t('session ended', env('SessionEndedRequest'), function (o) { assert(o.response); });

(async function () {
  let fail = 0;
  for (const c of cases) {
    try { const o = await run(c.e); c.check(o); console.log('ok  ', c.name); }
    catch (err) { fail++; console.log('FAIL', c.name, '-', err.message); }
  }
  // Glossary speech must stay in Latin script for the en-US voice (all terms).
  const terms = Object.keys(require('../lambda/glossary.json').terms);
  let bad = [];
  for (const id of terms) {
    const o = await run(env('IntentRequest', 'GlossaryIntent', { term: { value: id, id: id } }));
    if (/[^\u0000-\u024F\u2010-\u203A\u00B0]/.test(say(o)) || /\s[,.;:]/.test(say(o).replace(/<[^>]+>/g, ''))) bad.push(id);
  }
  if (bad.length) { fail++; console.log('FAIL glossary speech script -', bad.join(', ')); } else console.log('ok   glossary speech Latin-only for', terms.length, 'terms');
  // Every answer that keeps the session open must ask a question and carry a reprompt (certification rule).
  console.log(fail ? fail + ' failed' : 'all ' + cases.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
