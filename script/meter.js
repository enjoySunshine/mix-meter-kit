"use strict";

const { RenderingAudioContext } = require("../src");

const idx = [0, 1, 2, 10, 63];
const tidx = [0, 32, 64, 127];

function pick(arr, ids) {
  return ids.map((i) => arr[i]).join(" ");
}

function mono() {
  const ctx = new RenderingAudioContext({
    sampleRate: 3000,
    numberOfChannels: 1,
    blockSize: 128,
  });
  const src = ctx.createConstantSource();
  src.offset.value = 1;
  const an = ctx.createAnalyser();
  an.fftSize = 128;
  src.connect(an);
  an.connect(ctx.destination);
  src.start(0);
  ctx.processTo(128 / 3000);
  const td = new Float32Array(an.fftSize);
  an.getFloatTimeDomainData(td);
  const mag = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(mag);
  const mag2 = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(mag2);
  console.log("单声时域", pick(td, tidx));
  console.log("单声一次", pick(mag, idx));
  console.log("单声两次", pick(mag2, idx));
}

function monoByte() {
  const ctx = new RenderingAudioContext({
    sampleRate: 3000,
    numberOfChannels: 1,
    blockSize: 128,
  });
  const src = ctx.createConstantSource();
  src.offset.value = 1;
  const an = ctx.createAnalyser();
  an.fftSize = 128;
  src.connect(an);
  an.connect(ctx.destination);
  src.start(0);
  ctx.processTo(128 / 3000);
  const byte = new Uint8Array(an.frequencyBinCount);
  an.getByteFrequencyData(byte);
  console.log("单声字节", pick(byte, idx));
}

function stereo(l, r, smooth) {
  const ctx = new RenderingAudioContext({
    sampleRate: 3000,
    numberOfChannels: 2,
    blockSize: 128,
  });
  const merger = ctx.createChannelMerger(2);
  const ls = ctx.createConstantSource();
  const rs = ctx.createConstantSource();
  ls.offset.value = l;
  rs.offset.value = r;
  ls.connect(merger, 0, 0);
  rs.connect(merger, 0, 1);
  const an = ctx.createAnalyser();
  an.fftSize = 128;
  if (smooth != null) an.smoothingTimeConstant = smooth;
  merger.connect(an);
  an.connect(ctx.destination);
  ls.start(0);
  rs.start(0);
  ctx.processTo(128 / 3000);
  const td = new Float32Array(an.fftSize);
  an.getFloatTimeDomainData(td);
  const mag = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(mag);
  const mag2 = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(mag2);
  const data = ctx.exportAsAudioData();
  return {
    td: pick(td, tidx),
    mag: pick(mag, idx),
    mag2: pick(mag2, idx),
    left: pick(data.channelData[0], tidx),
    right: pick(data.channelData[1], tidx),
  };
}

function show(label, l, r, smooth) {
  try {
    const o = stereo(l, r, smooth);
    console.log(label + "时域", o.td);
    console.log(label + "一次", o.mag);
    console.log(label + "两次", o.mag2);
    console.log(label + "左", o.left);
    console.log(label + "右", o.right);
  } catch (e) {
    console.log(label, String(e.message).replace(/\s+/g, " ").trim());
  }
}

mono();
monoByte();
show("并排", 1, 0.25, null);
show("只右", 0, 1, null);
show("不滑", 1, 0.25, 0);
