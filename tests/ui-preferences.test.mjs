import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme, readPreferences, modelOptionsFromStatus, selectModelConfig } from '../src/ui/preferences.mjs';
import { createState, setModelConfig, beginRequest, applyResult, editCandidate, acknowledgeCandidate, restoreOriginal, undo, stageText, serializeState } from '../src/ui/state.mjs';

test('system theme follows host before OS and explicit choice remains authoritative', () => {
  assert.equal(resolveTheme('system','light',true),'light');
  assert.equal(resolveTheme('system','dark',false),'dark');
  assert.equal(resolveTheme('system',undefined,true),'dark');
  assert.equal(resolveTheme('light','dark',true),'light');
  assert.equal(resolveTheme('dark','light',false),'dark');
});
test('corrupt preferences recover to safe local defaults without retaining arbitrary properties', () => {
  assert.deepEqual(readPreferences('{bad'),{theme:'system',model:'',effort:''});
  assert.deepEqual(readPreferences('{"theme":"sepia","model":42,"effort":null,"prompt":"secret"}'),{theme:'system',model:'',effort:''});
});
const options=[
  {id:'model-a',label:'A',reasoningEfforts:['low','high'],defaultEffort:'low',availability:'discovered'},
  {id:'model-b',label:'B',reasoningEfforts:['medium'],defaultEffort:'medium',availability:'discovered'}
];
test('model preferences retain only catalog-valid model and effort combinations', () => {
  assert.deepEqual(selectModelConfig({model:'model-a',effort:'high'},options),{model:'model-a',effort:'high'});
  assert.deepEqual(selectModelConfig({model:'model-b',effort:'high'},options),{model:'model-b',effort:'medium'});
  assert.deepEqual(selectModelConfig({model:'missing',effort:'high'},options,{configuredModel:'model-b',requestedEffort:'medium'}),{model:'model-b',effort:'medium'});
});
test('failed catalog discovery exposes only configured model, not invented alternatives', () => {
  assert.deepEqual(modelOptionsFromStatus({configuredModel:'configured-only',requestedEffort:'low'}),[{id:'configured-only',label:'configured-only',reasoningEfforts:['low'],defaultEffort:'low',availability:'configured'}]);
  assert.deepEqual(modelOptionsFromStatus({}),[]);
  assert.deepEqual(selectModelConfig({},modelOptionsFromStatus({})),{model:'',effort:''});
});
test('models without effort overrides keep an empty override instead of borrowing another model setting', () => {
  assert.deepEqual(selectModelConfig({model:'simple',effort:'high'},[{id:'simple',reasoningEfforts:[],defaultEffort:''}]),{model:'simple',effort:''});
});
test('changing model or effort prevents pending result from becoming a candidate', () => {
  const s=createState({scopeKey:'test',initialPrompt:'只讨论'});
  setModelConfig(s,{model:'model-a',effort:'low'});
  const token=beginRequest(s,'a');
  setModelConfig(s,{model:'model-a',effort:'high'});
  assert.equal(applyResult(s,token,{requestId:'a',enhanced:'旧配置候选'}),false);
  assert.equal(s.candidate,'');
  const second=beginRequest(s,'b');setModelConfig(s,{model:'model-b',effort:'medium'});
  assert.equal(applyResult(s,second,{requestId:'b',enhanced:'另一旧配置'}),false);
});
test('undo cannot adopt old-model candidate while new model remains selected', () => {
  const s=createState({scopeKey:'test',initialPrompt:'只讨论'});
  setModelConfig(s,{model:'model-a',effort:'low'});
  applyResult(s,beginRequest(s,'a'),{requestId:'a',enhanced:'模型 A 候选'});
  setModelConfig(s,{model:'model-b',effort:'medium'});
  assert.throws(()=>stageText(s));
  restoreOriginal(s); assert.equal(stageText(s),'只讨论');
  undo(s);assert.equal(s.candidate,'模型 A 候选');assert.equal(s.modelConfig.model,'model-b');assert.throws(()=>stageText(s));
  editCandidate(s,'用户核对后的文字');assert.throws(()=>stageText(s));
  acknowledgeCandidate(s);assert.equal(stageText(s),'用户核对后的文字');
});
test('selection and theme preferences remain outside draft history and serialized draft', () => {
  const s=createState({scopeKey:'test',initialPrompt:'只讨论'});
  const before=s.history.length;setModelConfig(s,{model:'model-b',effort:'medium'});
  assert.equal(s.history.length,before);
  const stored=JSON.parse(serializeState(s));
  assert.equal(stored.modelConfig,undefined);assert.equal(stored.theme,undefined);
});
