const WICKET_HI = {
  bowled: "बोल्ड",
  caught: "कैच आउट",
  lbw: "एलबीडब्ल्यू",
  "run out": "रन आउट",
  stumped: "स्टंप आउट",
};

function pick(lines, ball) {
  const seed = Math.abs((Number(ball.seq) || 0) * 17 + (Number(ball.runs) || 0) * 3);
  return lines[seed % lines.length];
}

function fill(line, ball) {
  return line
    .replaceAll("{batter}", ball.batter)
    .replaceAll("{bowler}", ball.bowler)
    .replaceAll("{runs}", String(ball.runs ?? 0))
    .replaceAll("{score}", `${ball.score?.runs ?? 0}/${ball.score?.wickets ?? 0}`)
    .replaceAll("{overs}", ball.score?.overs || "")
    .replaceAll("{wicket}", WICKET_HI[ball.wicketType] || "आउट");
}

export function hasHindi(text) {
  return /[\u0900-\u097F]/.test(String(text || ""));
}

export function hindiCommentary(ball) {
  if (!ball) return "माइक गरम है जनाब, पहली गेंद पड़ते ही सिद्धू स्टाइल कमेंट्री शुरू।";

  if (ball.wicket) {
    return fill(
      pick(
        [
          "जी हाँ दोस्तों, आउट! {batter} पवेलियन की सीढ़ियाँ चढ़ रहे हैं। {bowler} ने वो गेंद डाली जिसका जवाब बल्ले के पास नहीं था। {wicket}! स्कोर {score}।",
          "गए, गए, गए जनाब! {batter} चल दिए। ये विकेट नहीं, मैच का रुख बदलने वाली आँधी है। {bowler} हाथ उठाए खड़े हैं, स्कोर {score}।",
          "अरे बाप रे! बल्ला खामोश, गेंद ने भाषण दे दिया। {batter} {wicket}। स्टेडियम में पहले सन्नाटा, फिर शोर। ओवर {overs}।",
          "सुनिए जनाब, दबाव का फल मिल गया। {bowler} ने {batter} को चलता किया, {wicket}। स्कोरबोर्ड अब {score} पर अटक गया।",
          "विकेट! विकेट!! विकेट!!! {batter} का सफर यहीं थम गया। {bowler} की गेंद ने फैसला सुना दिया, {wicket}। स्कोर {score}।",
          "क्या गेंद थी दोस्तों! {batter} को समझ ही नहीं आया। {wicket}, और {bowler} जश्न में डूबे। ये शिकार याद रहेगा।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (ball.extraType === "wide") {
    return fill(
      pick(
        [
          "जी हाँ जनाब, वाइड! {bowler} की लाइन बिगड़ी, अंपायर का हाथ फैल गया। मुफ्त का रन, स्कोर {score}।",
          "अरे भाई, ये गेंद निशाने से बाहर भागी। वाइड! {bowler} को लाइन फिर से साधनी होगी। स्कोर {score}।",
          "वाइड दोस्तों! छोटे रन भी मैच में बड़े हो जाते हैं। {runs} अतिरिक्त जुड़े, स्कोरबोर्ड {score}।",
          "लाइन टूटी, अंपायर बोले वाइड। {batter} मुस्कुराए, {bowler} सिर हिला रहे हैं। स्कोर {score}।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (ball.extraType === "noball") {
    return fill(
      pick(
        [
          "नो बॉल जनाब! फ्रंट फुट की गलती, और अब फ्री हिट की दावत। {batter} के लिए ये तोहफा है। स्कोर {score}।",
          "अंपायर का हाथ उठा, नो बॉल! {bowler} ने नियम तोड़ा, {batter} अब खुलकर खेल सकते हैं। दबाव गेंदबाज़ पर।",
          "जी हाँ दोस्तों, नो बॉल का इनाम। अगली गेंद फ्री हिट! स्कोर {score}, और {bowler} पर पूरा दबाव।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (ball.extraType === "bye" || ball.extraType === "legbye") {
    return fill(
      pick(
        [
          "बाय रन जनाब! बल्ला नहीं लगा, फिर भी {runs} रन चोरी हो गए। स्कोर {score}।",
          "बिना शॉट के रन! विकेटकीपर से गेंद छूटी या लेग साइड से भागी। {runs} बाय, ओवर {overs}।",
          "अरे भाई, बल्ला सोया रहा और रन जाग गए। {runs} बाय, स्कोरबोर्ड {score}।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (ball.batRuns === 6 || ball.runs === 6) {
    return fill(
      pick(
        [
          "छक्का! छक्का!! छक्का!!! जी हाँ दोस्तों, {batter} ने {bowler} की गेंद को आसमान का टिकट थमा दिया। स्कोर {score}!",
          "उड़ गई, उड़ गई जनाब! {batter} का बल्ला गरजा, स्टेडियम गूँज उठा। ये छक्का यादों में बस जाएगा। स्कोर {score}।",
          "वाह जनाब वाह! ये शॉट नहीं, तूफान है। {batter} ने गेंद को बाउंड्री के पार चाँद तक भेज दिया। छक्का!",
          "क्या टाइमिंग, क्या क्लास! {batter} ने {bowler} को छक्के से करारा जवाब दिया। गेंद तारों से बात करने निकली। स्कोर {score}।",
          "स्टेडियम खड़ा हो गया दोस्तों! {batter} ने पूरी ताकत लगाई, गेंद रस्सी के पार। छक्का, ओवर {overs}, स्कोर {score}।",
          "अरे बाप रे, गेंद गायब! {batter} ने {bowler} की लाइन पढ़ी और आसमान में छेद कर दिया। छक्का जनाब, छक्का!",
        ],
        ball,
      ),
      ball,
    );
  }

  if (ball.batRuns === 4 || ball.runs === 4) {
    return fill(
      pick(
        [
          "चौका जनाब! {batter} ने {bowler} की गेंद रस्सी के पार सुला दी। क्या टाइमिंग है, स्कोर {score}!",
          "बाउंड्री दोस्तों! शॉट घास चीरता निकला, फील्डर दौड़े रह गए। {batter} का कमाल, स्कोर {score}।",
          "चार रन! गेंद सीमा रेखा पार, भीड़ खड़ी। {batter} ने {bowler} को बाउंड्री चखा दी। क्या क्लास है जनाब!",
          "जी हाँ, ये चौका क्लास है। {batter} का बल्ला बोला, गेंद ने जवाब नहीं दिया। स्कोर {score}, ओवर {overs}।",
          "रस्सी के पार! {batter} ने जगह देखी, समय देखा, और चौका जड़ दिया। फील्डर हाथ मलते रह गए।",
          "वाह भाई वाह! {batter} ने गेंद को बाउंड्री तक का रास्ता दिखा दिया। चौका, स्कोर अब {score}।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (!ball.runs) {
    return fill(
      pick(
        [
          "डॉट बॉल दोस्तों! {bowler} ने {batter} को ऐसे बाँधा जैसे शिकारी जाल बिछाए। स्कोर {score}, दबाव बढ़ रहा है।",
          "कोई रन नहीं जनाब। {batter} खेले, पर {bowler} की गेंद ने सारा रास्ता बंद कर दिया। ये गेंदबाज़ी की कला है।",
          "खामोश गेंद, बड़ा मतलब। {bowler} लय में हैं, {batter} को धैर्य रखना होगा। स्कोर {score}, ओवर {overs}।",
          "बल्ला चूका या बचाव? {batter} को एक रन भी नहीं मिला। {bowler} मुस्कुरा रहे हैं जनाब।",
          "डॉट! मैदान में सन्नाटा, स्कोरबोर्ड शांत। सुनिए दोस्तों, ये दबाव की गेंद थी।",
          "रन नहीं, पर लड़ाई जारी। {batter} अगली गेंद का इंतज़ार कर रहे हैं। स्कोर {score}, जंग अभी बाकी है।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (Number(ball.runs) === 1) {
    return fill(
      pick(
        [
          "एक रन जनाब! {batter} ने स्ट्राइक घुमाई। छोटा रन, बड़ा मतलब। स्कोर {score}, ओवर {overs}।",
          "सिंगल दोस्तों! {batter} ने {bowler} से एक रन चुराया और स्ट्राइक बदल दी। खेल धीरे-धीरे आगे बढ़ा।",
          "हल्का सा धक्का, तेज़ दौड़, एक रन। {batter} सुरक्षित, स्कोरबोर्ड {score}।",
          "जी हाँ, एक रन पूरा! {batter} ने दबाव थोड़ा कम किया। छोटे रन भी मैच बनाते हैं जनाब।",
          "सिंगल लेकर स्ट्राइक बदली। {batter} ने {bowler} की पकड़ से एक रन निकाल लिया। स्कोर {score}।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (Number(ball.runs) === 2) {
    return fill(
      pick(
        [
          "दो रन जनाब! {batter} और साथी दौड़े, फील्डिंग थोड़ी ढीली पड़ी। स्कोर {score}।",
          "अच्छी दौड़ दोस्तों, दो रन पूरे! {bowler} को फील्डर्स पर भरोसा करना पड़ा। ओवर {overs}।",
          "{batter} ने गेंद घुमाई और दो रन निकाल लिए। मेहनत के रन, स्कोर {score}।",
          "दो रन की चोरी जनाब! बल्लेबाज़ों की जोड़ी तेज़ दौड़ी, फील्डर लौटते रह गए। स्कोर {score}।",
        ],
        ball,
      ),
      ball,
    );
  }

  if (Number(ball.runs) === 3) {
    return fill(
      pick(
        [
          "तीन रन जनाब! लंबी दौड़, {batter} ने मैदान के कोने तक गेंद पहुँचाई। स्कोर {score}।",
          "तीन रन पूरे दोस्तों! फील्डर लौटे, बल्लेबाज़ हाँफते हुए। ये मेहनत के रन हैं, ओवर {overs}।",
          "तीसरा रन भी पूरा! {batter} की जोड़ी ने पूरा मैदान नाप दिया। स्कोर {score}, क्या दौड़ थी जनाब!",
        ],
        ball,
      ),
      ball,
    );
  }

  return fill("जी हाँ जनाब, {batter} ने {bowler} से {runs} रन लिए। स्कोर {score}, ओवर {overs}।", ball);
}

let speakToken = 0;

function hindiVoices() {
  return (window.speechSynthesis?.getVoices?.() || []).filter((voice) => {
    const lang = String(voice.lang || "").toLowerCase();
    return lang.startsWith("hi") || /hindi|lekha/i.test(voice.name);
  });
}

function pickBoothVoice() {
  const voices = hindiVoices();
  return (
    voices.find((voice) => /male|rishi|aman/i.test(voice.name) && !/lekha|female/i.test(voice.name)) ||
    voices.find((voice) => /lekha/i.test(voice.name)) ||
    voices[0] ||
    null
  );
}

function waitForVoices() {
  if (hindiVoices().length) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    window.setTimeout(done, 500);
  });
}

function speakPart(text, voice, token) {
  return new Promise((resolve) => {
    if (token !== speakToken || !text) return resolve();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "hi-IN";
    utter.rate = 0.98;
    utter.pitch = 0.86;
    utter.volume = 1;
    if (voice) utter.voice = voice;
    utter.onend = resolve;
    utter.onerror = resolve;
    window.speechSynthesis.speak(utter);
  });
}

export function speakHindi(text) {
  if (!window.speechSynthesis || !text) return;
  const token = ++speakToken;
  window.speechSynthesis.cancel();
  const parts = String(text)
    .split(/(?<=[।!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  (async () => {
    await waitForVoices();
    if (token !== speakToken) return;
    const voice = pickBoothVoice();
    for (const part of parts) {
      if (token !== speakToken) return;
      await speakPart(part, voice, token);
      if (token !== speakToken) return;
      await new Promise((resolve) => window.setTimeout(resolve, 90));
    }
  })();
}
