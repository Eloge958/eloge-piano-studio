"use strict";

const sounds = [
    ["Grand Piano", "Piano", "triangle"],
    ["Bright Piano", "Piano", "sine"],
    ["Soft Piano", "Piano", "sine"],
    ["Concert Piano", "Piano", "triangle"],
    ["Honky Tonk", "Piano", "square"],
    ["Electric Piano 1", "EP", "sine"],
    ["Electric Piano 2", "EP", "triangle"],
    ["Rhodes Piano", "EP", "sine"],
    ["DX Electric Piano", "EP", "sine"],
    ["FM Piano", "EP", "triangle"],
    ["Church Organ", "Organ", "sine"],
    ["Pipe Organ", "Organ", "sine"],
    ["Jazz Organ", "Organ", "square"],
    ["Rock Organ", "Organ", "square"],
    ["Drawbar Organ", "Organ", "sawtooth"],
    ["Warm Organ", "Organ", "sine"],
    ["Solo Strings", "Strings", "sawtooth"],
    ["Slow Strings", "Strings", "triangle"],
    ["Orchestra Strings", "Strings", "sawtooth"],
    ["Violin", "Strings", "sawtooth"],
    ["Viola", "Strings", "triangle"],
    ["Cello", "Strings", "sawtooth"],
    ["Contrabass", "Strings", "triangle"],
    ["String Ensemble", "Strings", "sawtooth"],
    ["Warm Pad", "Pads", "sine"],
    ["Soft Pad", "Pads", "triangle"],
    ["Atmosphere Pad", "Pads", "sine"],
    ["Dream Pad", "Pads", "sine"],
    ["Choir Pad", "Pads", "triangle"],
    ["Ambient Pad", "Pads", "sine"],
    ["Analog Pad", "Pads", "sawtooth"],
    ["Warm Synth Pad", "Pads", "triangle"],
    ["Lead Synth", "Synth", "sawtooth"],
    ["Analog Lead", "Synth", "square"],
    ["Soft Synth", "Synth", "sine"],
    ["Square Lead", "Synth", "square"],
    ["Saw Lead", "Synth", "sawtooth"],
    ["Synth Brass", "Synth", "sawtooth"],
    ["Acoustic Guitar", "Guitar", "triangle"],
    ["Nylon Guitar", "Guitar", "triangle"],
    ["Steel Guitar", "Guitar", "sine"],
    ["Electric Guitar", "Guitar", "square"],
    ["Clean Guitar", "Guitar", "sine"],
    ["Acoustic Bass", "Bass", "triangle"],
    ["Finger Bass", "Bass", "triangle"],
    ["Electric Bass", "Bass", "square"],
    ["Synth Bass", "Bass", "sawtooth"],
    ["Deep Bass", "Bass", "sine"],
    ["Choir Aah", "Choir", "sine"],
    ["Choir Ooh", "Choir", "triangle"],
    ["Angel Voices", "Choir", "sine"],
    ["Vocal Pad", "Choir", "triangle"],
    ["Flute", "Other", "sine"],
    ["Pan Flute", "Other", "sine"],
    ["Music Box", "Other", "triangle"],
    ["Bell", "Other", "sine"],
    ["Marimba", "Other", "triangle"],
    ["Vibraphone", "Other", "sine"],
    ["Warm Brass", "Other", "sawtooth"],
    ["Trumpet", "Other", "sawtooth"]
];

const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const whiteNotes = new Set([0, 2, 4, 5, 7, 9, 11]);
const padNames = ["C MAJEUR", "LA MINEUR", "FA MAJEUR", "SOL MAJEUR", "RÉ MINEUR", "MI MINEUR", "SI DIMINUÉ", "DO OCTAVE"];
const padChords = [
    [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62],
    [50, 53, 57], [52, 55, 59], [59, 62, 65], [60, 72]
];

let audioContext;
let masterGain;
let reverbDelay;
let reverbGain;
let chorusDelay;
let chorusGain;
let chorusDepth;
let volume = 0.8;
let transpose = 0;
let octave = 0;
let currentSound = 0;
let sustain = false;
let layerEnabled = false;
let splitEnabled = false;
let reverbEnabled = false;
let chorusEnabled = false;
let powerOn = true;
let activeNotes = new Map();
let sustainedNotes = new Set();
let metronomeTimer = null;
let mediaRecorder = null;
let recordingDestination = null;
let recordedChunks = [];
let recording = false;

const byId = id => document.getElementById(id);

function initAudio() {
    if (!powerOn) return false;

    if (!audioContext) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
            alert("L’audio n’est pas pris en charge par ce navigateur.");
            return false;
        }

        audioContext = new AudioContextClass();
        masterGain = audioContext.createGain();
        masterGain.gain.value = volume;
        masterGain.connect(audioContext.destination);

        reverbDelay = audioContext.createDelay(1);
        reverbDelay.delayTime.value = 0.12;
        reverbGain = audioContext.createGain();
        reverbGain.gain.value = 0;
        reverbDelay.connect(reverbGain);
        reverbGain.connect(masterGain);

        chorusDelay = audioContext.createDelay(0.05);
        chorusDelay.delayTime.value = 0.025;
        chorusGain = audioContext.createGain();
        chorusGain.gain.value = 0;
        chorusDelay.connect(chorusGain);
        chorusGain.connect(masterGain);

        const chorusLfo = audioContext.createOscillator();
        chorusDepth = audioContext.createGain();
        chorusLfo.frequency.value = 0.8;
        chorusDepth.gain.value = 0.008;
        chorusLfo.connect(chorusDepth);
        chorusDepth.connect(chorusDelay.delayTime);
        chorusLfo.start();
    }

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }
    return true;
}

function frequencyFromNote(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
}

function playNote(midi, source = "keyboard") {
    if (!powerOn || activeNotes.has(midi) || !initAudio()) return;

    const adjustedNote = midi + transpose + octave * 12;
    const soundIndex = splitEnabled && midi < 60 ? 43 : currentSound;
    createVoice(adjustedNote, sounds[soundIndex], midi, source);

    if (layerEnabled) {
        createVoice(adjustedNote, sounds[16], midi, `${source}-layer`, 0.35);
    }
}

function createVoice(note, preset, originalNote, source, level = 1) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    const slowAttack = ["Strings", "Pads", "Choir"].includes(preset[1]);
    const attack = slowAttack ? 0.5 : 0.025;
    const voiceGain = 0.13 * level;

    oscillator.type = preset[2];
    oscillator.frequency.value = frequencyFromNote(note);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(voiceGain, now + attack);
    oscillator.connect(gain);
    gain.connect(masterGain);
    gain.connect(reverbDelay);
    gain.connect(chorusDelay);
    oscillator.start(now);

    const voices = activeNotes.get(originalNote) || [];
    voices.push({ oscillator, gain, source });
    activeNotes.set(originalNote, voices);
}

function stopNote(midi) {
    if (!activeNotes.has(midi)) return;
    if (sustain) {
        sustainedNotes.add(midi);
        return;
    }
    releaseNote(midi);
}

function releaseNote(midi) {
    const voices = activeNotes.get(midi);
    if (!voices || !audioContext) return;

    const now = audioContext.currentTime;
    voices.forEach(({ oscillator, gain }) => {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.12);
        oscillator.stop(now + 0.6);
    });
    activeNotes.delete(midi);
    sustainedNotes.delete(midi);
}

function releaseAllNotes() {
    [...activeNotes.keys()].forEach(releaseNote);
    sustainedNotes.clear();
    document.querySelectorAll(".piano-key.active, .pad-grid button.active").forEach(key => {
        key.classList.remove("active");
    });
}

function setPressed(button, pressed) {
    button.setAttribute("aria-pressed", String(pressed));
}

function buildKeyboard() {
    const keyboard = byId("keyboard");
    for (let octaveIndex = 0; octaveIndex < 3; octaveIndex++) {
        const group = document.createElement("div");
        group.className = "octave-keys";
        group.setAttribute("aria-label", `Octave ${octaveIndex + 1}`);

        for (let noteIndex = 0; noteIndex < 12; noteIndex++) {
            const midi = 48 + octaveIndex * 12 + noteIndex;
            const key = document.createElement("button");
            const black = !whiteNotes.has(noteIndex);
            key.type = "button";
            key.className = `piano-key${black ? " black-key" : ""}`;
            key.textContent = noteNames[noteIndex];
            key.setAttribute("aria-label", `${noteNames[noteIndex]} ${Math.floor(midi / 12) - 1}`);
            key.dataset.note = String(midi);
            if (black) {
                const whitePosition = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }[noteIndex];
                key.style.left = `${(whitePosition + 1) * 100 / 7}%`;
            }

            key.addEventListener("pointerdown", event => {
                event.preventDefault();
                key.setPointerCapture(event.pointerId);
                key.classList.add("active");
                playNote(midi);
            });
            const release = () => {
                if (!key.classList.contains("active")) return;
                key.classList.remove("active");
                stopNote(midi);
            };
            key.addEventListener("pointerup", release);
            key.addEventListener("pointercancel", release);
            key.addEventListener("lostpointercapture", release);
            key.addEventListener("keydown", event => {
                if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                    event.preventDefault();
                    key.classList.add("active");
                    playNote(midi);
                }
            });
            key.addEventListener("keyup", event => {
                if (event.key === " " || event.key === "Enter") {
                    key.classList.remove("active");
                    stopNote(midi);
                }
            });
            group.appendChild(key);
        }
        keyboard.appendChild(group);
    }
}

function populateSoundPicker() {
    const select = byId("soundSelect");
    const categories = new Map();
    sounds.forEach(([name, category], index) => {
        if (!categories.has(category)) {
            const group = document.createElement("optgroup");
            group.label = category;
            categories.set(category, group);
            select.appendChild(group);
        }
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = name;
        categories.get(category).appendChild(option);
    });
}

function selectSound(index) {
    if (!Number.isInteger(index) || index < 0 || index >= sounds.length) return;
    currentSound = index;
    byId("soundName").textContent = sounds[index][0];
    byId("soundCategory").textContent = sounds[index][1];
    releaseAllNotes();
}

function updateValue(id, value) {
    byId(id).textContent = String(value);
}

function createPads() {
    const container = byId("padGrid");
    padNames.forEach((name, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = name;
        button.addEventListener("pointerdown", event => {
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            button.classList.add("active");
            padChords[index].forEach(note => playNote(note, "pad"));
        });
        const release = () => {
            if (!button.classList.contains("active")) return;
            button.classList.remove("active");
            padChords[index].forEach(stopNote);
        };
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
        button.addEventListener("lostpointercapture", release);
        container.appendChild(button);
    });
}

function toggleEffect(button, enabled, onChange) {
    const next = !enabled;
    onChange(next);
    setPressed(button, next);
    return next;
}

function toggleMetronome() {
    const button = byId("metronomeButton");
    if (metronomeTimer !== null) {
        clearInterval(metronomeTimer);
        metronomeTimer = null;
        button.textContent = "MÉTRONOME";
        setPressed(button, false);
        return;
    }
    if (!initAudio()) return;

    let beat = 0;
    metronomeTimer = window.setInterval(() => {
        if (!audioContext || !powerOn) return;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const now = audioContext.currentTime;
        oscillator.frequency.value = beat % 4 === 0 ? 1200 : 800;
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        oscillator.connect(gain);
        gain.connect(masterGain);
        oscillator.start(now);
        oscillator.stop(now + 0.09);
        beat++;
    }, 600);
    button.textContent = "ARRÊTER";
    setPressed(button, true);
}

function toggleRecording() {
    const button = byId("recordButton");
    if (recording) {
        mediaRecorder.stop();
        recording = false;
        button.textContent = "ENREGISTRER";
        return;
    }
    if (!initAudio() || !window.MediaRecorder) {
        alert("L’enregistrement n’est pas disponible dans ce navigateur.");
        return;
    }

    recordingDestination = audioContext.createMediaStreamDestination();
    masterGain.connect(recordingDestination);
    recordedChunks = [];
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
        .find(type => MediaRecorder.isTypeSupported(type));
    mediaRecorder = new MediaRecorder(
        recordingDestination.stream,
        mimeType ? { mimeType } : undefined
    );
    mediaRecorder.addEventListener("dataavailable", event => {
        if (event.data.size > 0) recordedChunks.push(event.data);
    });
    mediaRecorder.addEventListener("stop", () => {
        const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
        if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "Eloge-Piano-Recording.webm";
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        masterGain.disconnect(recordingDestination);
        recordingDestination = null;
    }, { once: true });
    mediaRecorder.start();
    recording = true;
    button.textContent = "ARRÊTER L’ENREGISTREMENT";
}

function installServiceWorker() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
        navigator.serviceWorker.register("./service-worker.js");
    }
}

buildKeyboard();
populateSoundPicker();
createPads();
installServiceWorker();

byId("soundButton").addEventListener("click", () => {
    byId("soundSelect").value = String(currentSound);
    byId("soundDialog").showModal();
});
byId("soundDialog").addEventListener("close", () => {
    if (byId("soundDialog").returnValue === "confirm") {
        selectSound(Number(byId("soundSelect").value));
    }
});

byId("transposeDown").addEventListener("click", () => {
    transpose = Math.max(-12, transpose - 1);
    updateValue("transposeValue", transpose);
});
byId("transposeUp").addEventListener("click", () => {
    transpose = Math.min(12, transpose + 1);
    updateValue("transposeValue", transpose);
});
byId("octaveDown").addEventListener("click", () => {
    octave = Math.max(-2, octave - 1);
    updateValue("octaveValue", octave);
});
byId("octaveUp").addEventListener("click", () => {
    octave = Math.min(2, octave + 1);
    updateValue("octaveValue", octave);
});
byId("volume").addEventListener("input", event => {
    volume = Number(event.target.value) / 100;
    if (masterGain) {
        masterGain.gain.setTargetAtTime(volume, audioContext.currentTime, 0.03);
    }
});

byId("layerButton").addEventListener("click", event => {
    layerEnabled = toggleEffect(event.currentTarget, layerEnabled, value => { layerEnabled = value; });
});
byId("splitButton").addEventListener("click", event => {
    splitEnabled = toggleEffect(event.currentTarget, splitEnabled, value => { splitEnabled = value; });
});
byId("padButton").addEventListener("click", event => {
    const visible = byId("padGrid").hidden;
    byId("padGrid").hidden = !visible;
    setPressed(event.currentTarget, visible);
});
byId("reverbButton").addEventListener("click", event => {
    if (!initAudio()) return;
    reverbEnabled = toggleEffect(event.currentTarget, reverbEnabled, value => {
        reverbEnabled = value;
        reverbGain.gain.setTargetAtTime(value ? 0.2 : 0, audioContext.currentTime, 0.04);
    });
});
byId("chorusButton").addEventListener("click", event => {
    if (!initAudio()) return;
    chorusEnabled = toggleEffect(event.currentTarget, chorusEnabled, value => {
        chorusEnabled = value;
        chorusGain.gain.setTargetAtTime(value ? 0.35 : 0, audioContext.currentTime, 0.04);
    });
});
byId("sustainButton").addEventListener("click", event => {
    sustain = !sustain;
    setPressed(event.currentTarget, sustain);
    if (!sustain) [...sustainedNotes].forEach(releaseNote);
});
byId("powerButton").addEventListener("click", event => {
    powerOn = !powerOn;
    event.currentTarget.textContent = powerOn ? "ON" : "OFF";
    setPressed(event.currentTarget, powerOn);
    if (powerOn) {
        initAudio();
    } else {
        releaseAllNotes();
        if (audioContext) audioContext.suspend();
        if (metronomeTimer !== null) toggleMetronome();
        if (recording) toggleRecording();
    }
});
byId("metronomeButton").addEventListener("click", toggleMetronome);
byId("recordButton").addEventListener("click", toggleRecording);
byId("settingsButton").addEventListener("click", () => {
    alert("ÉLOGE PIANO STUDIO\n\n60 sons · Clavier virtuel 3 octaves\nWeb Audio · Enregistrement audio");
});

console.log("ÉLOGE PIANO STUDIO prêt.");
