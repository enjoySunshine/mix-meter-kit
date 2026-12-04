"use strict";

require("run-with-mocha");

const assert = require("assert");
const np = require("../../helpers/np");
const AudioContext = require("../../../src/impl/AudioContext");
const AnalyserNode = require("../../../src/impl/AnalyserNode");
const OscillatorNode = require("../../../src/impl/OscillatorNode");
const ConstantSourceNode = require("../../../src/impl/ConstantSourceNode");
const ChannelMergerNode = require("../../../src/impl/ChannelMergerNode");

const context = new AudioContext({ sampleRate: 8000, blockSize: 32 });

// test nodes
let oscillator;
let analyser;
let channel;
let channels;

describe("impl/AnalyserNode", () => {
  beforeEach(() => {
    channel = new Float32Array(context.blockSize);
    channels = [channel];

    // create nodes
    oscillator = new OscillatorNode(context);
    analyser = new AnalyserNode(context);
    analyser.setFftSize(context.blockSize);

    // connect nodes
    oscillator.connect(analyser);
    analyser.connect(context.getDestination());

    // resume
    oscillator.start();
    context.resume();
  });

  afterEach(() => {
    analyser.disconnect(context.getDestination());
    oscillator.disconnect(analyser);
  });

  it("should get time domain data (float)", () => {
    const waveform = new Float32Array(channel.length);

    analyser.getFloatTimeDomainData(waveform);
    assert.deepEqual(waveform, np.zeros(waveform.length));

    context.process(channels, 0);
    analyser.getFloatTimeDomainData(waveform);

    assert.deepEqual(waveform, channel);
  });

  it("should get time domain data (byte)", () => {
    const waveform = new Uint8Array(channel.length);

    analyser.getByteTimeDomainData(waveform);
    assert.deepEqual(waveform, np.full(waveform.length, 128));

    context.process(channels, 0);
    analyser.getByteTimeDomainData(waveform);

    assert.deepEqual(waveform, [
      128, 171, 209, 237, 253, 253, 239, 212,
      174, 132,  88,  49,  20,   3,   1,  14,
      40,   77, 119, 163, 202, 233, 251, 254,
      243, 218, 182, 139,  96,  56,  24,   5,
    ]);
  });

  it("should get frequency data (float)", () => {
    const spectrum = new Float32Array(channel.length);

    analyser.getFloatFrequencyData(spectrum);
    assert.deepEqual(spectrum, np.zeros(spectrum.length));

    context.process(channels, 0);
    analyser.getFloatFrequencyData(spectrum);

    assert(spectrum[0] === -31.810009002685547);
    assert(spectrum[4] === -52.464996337890625);
    assert(spectrum[8] === -99.65359497070312);
    assert(spectrum[15] === -114.25790405273438);
  });

  it("should get frequency data (byte)", () => {
    const spectrum = new Uint8Array(channel.length);

    analyser.getByteFrequencyData(spectrum);
    // assert.deepEqual(spectrum, np.full(spectrum.length, 255));

    context.process(channels, 0);
    analyser.getByteFrequencyData(spectrum);

    assert(spectrum[0] === 248);
    assert(spectrum[4] === 173);
    assert(spectrum[8] === 1);
    assert(spectrum[15] === 0);
  });
});

describe("impl/AnalyserNode with a multi-channel input", () => {
  let stereoContext;
  let analyser;
  let merger;
  let leftSource;
  let rightSource;

  beforeEach(() => {
    stereoContext = new AudioContext({ sampleRate: 8000, blockSize: 32 });

    leftSource = new ConstantSourceNode(stereoContext);
    rightSource = new ConstantSourceNode(stereoContext);
    rightSource.getOffset().setValueAtTime(0.25, 0);
    merger = new ChannelMergerNode(stereoContext, { numberOfInputs: 2 });
    analyser = new AnalyserNode(stereoContext);
    analyser.setFftSize(32);

    leftSource.connect(merger, 0, 0);
    rightSource.connect(merger, 0, 1);
    merger.connect(analyser);
    analyser.connect(stereoContext.getDestination());

    leftSource.start();
    rightSource.start();
    stereoContext.resume();
  });

  it("should down-mix stereo input to mono without throwing", () => {
    const input = [
      new Float32Array(stereoContext.blockSize),
      new Float32Array(stereoContext.blockSize),
    ];
    const waveform = new Float32Array(analyser.getFftSize());

    assert.doesNotThrow(() => {
      stereoContext.process(input, 0);
    });
    analyser.getFloatTimeDomainData(waveform);

    // 0.5 * (1 + 0.25) === 0.625
    assert.deepEqual(waveform, np.full(waveform.length, 0.625));
  });

  it("should keep the output channels untouched", () => {
    const input = [
      new Float32Array(stereoContext.blockSize),
      new Float32Array(stereoContext.blockSize),
    ];

    stereoContext.process(input, 0);

    const output = analyser.outputs[0].bus.getChannelData();

    assert(output.length === 2);
    assert.deepEqual(output[0], np.full(output[0].length, 1));
    assert.deepEqual(output[1], np.full(output[1].length, 0.25));
  });

  it("should not read silence when only the right channel has sound", () => {
    leftSource.getOffset().setValueAtTime(0, 0);
    rightSource.getOffset().setValueAtTime(1, 0);

    const input = [
      new Float32Array(stereoContext.blockSize),
      new Float32Array(stereoContext.blockSize),
    ];
    const waveform = new Float32Array(analyser.getFftSize());

    stereoContext.process(input, 0);
    analyser.getFloatTimeDomainData(waveform);

    // 0.5 * (0 + 1) === 0.5 under speakers interpretation
    assert.deepEqual(waveform, np.full(waveform.length, 0.5));
  });

  it("should not smooth the spectrum when smoothing is disabled", () => {
    analyser.setSmoothingTimeConstant(0);

    const input = [
      new Float32Array(stereoContext.blockSize),
      new Float32Array(stereoContext.blockSize),
    ];
    const first = new Float32Array(analyser.getFrequencyBinCount());
    const second = new Float32Array(analyser.getFrequencyBinCount());

    stereoContext.process(input, 0);
    analyser.getFloatFrequencyData(first);
    analyser.getFloatFrequencyData(second);

    assert.deepEqual(second, first);
  });
});
