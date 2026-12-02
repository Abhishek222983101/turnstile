pragma circom 2.1.6;
include "lib/poseidon.circom";
include "lib/bitify.circom";
include "lib/comparators.circom";

// Turnstile fee audit. A seller proves, without revealing what it earned, that the fee it pays the facilitator is exactly
//   fee = floor(total * feeBps / 10000)   where total = the sum of the payments it committed to.
// Private: the N payment amounts (uqor, 0 = unused slot) and a blinding salt.
// Public:  feeBps, fee, and commitment = Poseidon(Poseidon(amounts), salt), which the seller can open later to an auditor.
template FeeAudit(N) {
    signal input amounts[N];
    signal input salt;
    signal input feeBps;
    signal input fee;
    signal output commitment;

    var total = 0;
    component range[N];
    for (var i = 0; i < N; i++) { range[i] = Num2Bits(64); range[i].in <== amounts[i]; total += amounts[i]; }

    component h = Poseidon(N);
    for (var i = 0; i < N; i++) { h.inputs[i] <== amounts[i]; }
    component c = Poseidon(2);
    c.inputs[0] <== h.out; c.inputs[1] <== salt;
    commitment <== c.out;

    signal prod;
    prod <== total * feeBps;
    signal rem;
    rem <-- prod % 10000;
    fee * 10000 + rem === prod;
    component remLt = LessThan(14);
    remLt.in[0] <== rem; remLt.in[1] <== 10000; remLt.out === 1;
    component bpsOk = LessEqThan(14);
    bpsOk.in[0] <== feeBps; bpsOk.in[1] <== 10000; bpsOk.out === 1;
    component feeRange = Num2Bits(64);
    feeRange.in <== fee;
}
component main { public [feeBps, fee] } = FeeAudit(16);
