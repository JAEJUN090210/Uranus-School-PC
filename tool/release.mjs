// 빌드한 설치 파일을 배포할 이름으로 옮기고, 앱이 새 버전을 확인할 때 읽는 파일을 만든다.
// 사용법: node tool/release.mjs 버전 넣을폴더
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [version, output] = process.argv.slice(2);
if (!version || !output) throw new Error("버전과 넣을 폴더를 적어 주세요.");
const cargo = readFileSync("Cargo.toml", "utf8").match(/^version = "(.+)"$/m)?.[1];
if (cargo !== version) throw new Error(`Cargo.toml의 버전(${cargo})과 태그(${version})가 달라요.`);

const built = "target/release/bundle/nsis";
const releases = "https://github.com/JAEJUN090210/Uranus-School-PC/releases/download";
mkdirSync(output, { recursive: true });
for (const app of ["teacher", "student"]) {
  const { productName, plugins } = JSON.parse(
    readFileSync(`apps/${app}/src-tauri/tauri.conf.json`, "utf8"),
  );
  // 공개 키 없이 배포하면 그 앱은 다시는 업데이트할 수 없다.
  if (!plugins.updater.pubkey) throw new Error(`${productName}에 공개 키가 없어요.`);
  const file = readdirSync(built).find(
    (name) => name === `${productName}_${version}_x64-setup.exe`,
  );
  if (!file) throw new Error(`${productName}의 설치 파일이 없어요.`);
  // GitHub은 파일 이름의 한글을 지운다.
  const name = `uranus-school-${app}_${version}_x64-setup.exe`;
  copyFileSync(join(built, file), join(output, name));
  const update = {
    version,
    pub_date: new Date().toISOString(),
    platforms: {
      "windows-x86_64": {
        url: `${releases}/v${version}/${name}`,
        signature: readFileSync(join(built, `${file}.sig`), "utf8"),
      },
    },
  };
  writeFileSync(join(output, `${app}.json`), `${JSON.stringify(update, null, 2)}\n`);
}
