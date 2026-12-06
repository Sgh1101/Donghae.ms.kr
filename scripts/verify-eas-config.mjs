/**
 * EAS 설정만 검사한다. eas login, build:configure, build 는 실행하지 않는다.
 * projectId 가 비어 있는 것은 실패가 아니다. 사람이 로그인하기 전의 정상 상태다.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function readJson(name) {
  return JSON.parse(readFileSync(join(root, name), 'utf8'));
}

function fail(message) {
  console.error(`EAS 설정 확인 실패: ${message}`);
  process.exit(1);
}

const eas = readJson('eas.json');
const app = readJson('app.json');
const preview = eas.build?.preview?.android?.buildType;
const production = eas.build?.production?.android?.buildType;
const packageName = app.expo?.android?.package;
const projectId = app.expo?.extra?.eas?.projectId;

if (eas.cli?.requireCommit !== true) fail('cli.requireCommit 이 true 가 아닙니다.');
if (preview !== 'apk') fail(`preview android.buildType 은 apk 여야 합니다. 지금 값: ${preview ?? '없음'}`);
if (production !== 'app-bundle') {
  fail(`production android.buildType 은 app-bundle 여야 합니다. 지금 값: ${production ?? '없음'}`);
}
if (packageName !== 'com.sgh1101.classboard') {
  fail(`android.package 가 com.sgh1101.classboard 가 아닙니다. 지금 값: ${packageName ?? '없음'}`);
}
if (app.expo?.slug !== 'classboard') fail('slug 가 classboard 가 아닙니다.');

const easText = readFileSync(join(root, 'eas.json'), 'utf8');
if (/NEIS_API_KEY|EXPO_PUBLIC_NEIS|service_role|eyJ/.test(easText)) {
  fail('eas.json 에 키로 보이는 값이 있습니다.');
}

if (typeof projectId === 'string' && projectId.trim().length > 0) {
  console.log(`projectId 가 있습니다. 이 스크립트는 빌드를 실행하지 않습니다. (${projectId.length}자)`);
} else {
  console.log('projectId 없음. eas login 과 eas build 는 실행하지 않습니다. preview=apk, production=app-bundle.');
}
