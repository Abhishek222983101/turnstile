// Compile the circuit and run a (single-contributor, testnet-only) Groth16 setup. Outputs build/{fee_audit.r1cs,fee_audit_js/,fee_audit.zkey,vkey.json} and contracts/src/FeeAuditVerifier.sol.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
const bin = (n) => `node_modules/.bin/${n}`, run = (b, a) => { console.log("$", b, a.join(" ")); execFileSync(bin(b), a, { stdio: "inherit" }); };
mkdirSync("build", { recursive: true });
run("circom2", ["circuits/fee_audit.circom", "--r1cs", "--wasm", "--sym", "-o", "build", "-l", "circuits"]);
if (!existsSync("build/pot13_final.ptau")) {
  run("snarkjs", ["powersoftau", "new", "bn128", "13", "build/pot13_0.ptau"]);
  run("snarkjs", ["powersoftau", "contribute", "build/pot13_0.ptau", "build/pot13_1.ptau", "--name=turnstile-local", `-e=${randomBytes(32).toString("hex")}`]);
  run("snarkjs", ["powersoftau", "prepare", "phase2", "build/pot13_1.ptau", "build/pot13_final.ptau"]);
}
run("snarkjs", ["groth16", "setup", "build/fee_audit.r1cs", "build/pot13_final.ptau", "build/fee_audit_0.zkey"]);
run("snarkjs", ["zkey", "contribute", "build/fee_audit_0.zkey", "build/fee_audit.zkey", "--name=turnstile-local", `-e=${randomBytes(32).toString("hex")}`]);
run("snarkjs", ["zkey", "export", "verificationkey", "build/fee_audit.zkey", "build/vkey.json"]);
run("snarkjs", ["zkey", "export", "solidityverifier", "build/fee_audit.zkey", "../../contracts/src/FeeAuditVerifier.sol"]);
console.log("circuit info:", execFileSync(bin("snarkjs"), ["r1cs", "info", "build/fee_audit.r1cs"], { encoding: "utf8" }).trim().split("\n").slice(-6).join(" | "));
