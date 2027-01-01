import test from 'node:test';
import assert from 'node:assert/strict';
import { preferredTheme, resolveTheme, watchTheme } from '../src/lib/theme.js';

test('First launch and incomplete onboarding use the adaptive violet palette', () => {
  for (const prefs of [undefined, {}, {onboarded:false, theme:"natural"}]) {
    const theme = preferredTheme(prefs);
    assert.equal(theme, "violet");
    assert.equal(resolveTheme(theme,false), "violet");
    assert.equal(resolveTheme(theme,true), "violet-night");
  }
  for (const theme of ["natural","dark","system","iris"]) {
    assert.equal(preferredTheme({theme,onboarded:true}), theme);
  }
  assert.equal(resolveTheme("unknown",false), "violet");
});

function systemTheme(dark) {
  const listeners = new Set();
  return {matches:dark,addEventListener:(_,callback)=>listeners.add(callback),removeEventListener:(_,callback)=>listeners.delete(callback),change(value){this.matches=value;for(const listener of listeners)listener();},get listenerCount(){return listeners.size;}};
}

test('System follows the OS, while explicit choices remain independent',()=>{
  assert.equal(resolveTheme('system',true),'dark');assert.equal(resolveTheme('system',false),'natural');
  assert.equal(resolveTheme('natural',true),'natural');assert.equal(resolveTheme('dark',false),'dark');
});

test('A system preference responds to OS changes and releases its listener',()=>{
  const media=systemTheme(false);const seen=[];const stop=watchTheme('system',media,value=>seen.push(value));
  media.change(true);media.change(false);assert.deepEqual(seen,['natural','dark','natural']);
  stop();assert.equal(media.listenerCount,0);media.change(true);assert.deepEqual(seen,['natural','dark','natural']);
});

test('An explicit preview never changes when the OS changes',()=>{
  const media=systemTheme(false);const seen=[];const stop=watchTheme('dark',media,value=>seen.push(value));
  media.change(true);media.change(false);assert.deepEqual(seen,['dark']);assert.equal(media.listenerCount,0);stop();
});

test('Switching out of System removes its old callbacks',()=>{
  const media=systemTheme(true);const seen=[];const stop=watchTheme('system',media,value=>seen.push(value));stop();
  const stopPreview=watchTheme('natural',media,value=>seen.push(value));media.change(false);media.change(true);
  assert.deepEqual(seen,['dark','natural']);stopPreview();
});
