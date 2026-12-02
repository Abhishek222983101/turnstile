// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

interface IFeeVerifier {
    function verifyProof(uint[2] calldata a, uint[2][2] calldata b, uint[2] calldata c, uint[3] calldata pubSignals) external view returns (bool);
}

/// @title FeeAudit
/// @notice Verifies, on QoreChain's EVM (BN254 pairing precompile), a Groth16 zero-knowledge proof that a seller's facilitator fee is exactly
/// `feeBps / 10000` of the payments it committed to, without revealing those payments or their total. Public signals are
/// [commitment, feeBps, fee]; `commitment` = Poseidon(Poseidon(16 amounts), salt), which the seller can open later to an auditor.
/// `check` is a free view; `record` stores the audited fee on chain so anyone can read it.
contract FeeAudit {
    IFeeVerifier public immutable verifier;
    struct Audit { address seller; uint64 feeBps; uint128 fee; uint64 at; }
    mapping(uint256 => Audit) public audits; // key = commitment
    uint256 public count;
    event FeeAudited(uint256 indexed commitment, address indexed seller, uint64 feeBps, uint128 fee);
    error BadProof();
    error AlreadyRecorded();
    constructor(IFeeVerifier v) { verifier = v; }

    function check(uint[2] calldata a, uint[2][2] calldata b, uint[2] calldata c, uint[3] calldata pub) public view returns (bool) { return verifier.verifyProof(a, b, c, pub); }

    function record(uint[2] calldata a, uint[2][2] calldata b, uint[2] calldata c, uint[3] calldata pub) external {
        if (audits[pub[0]].at != 0) revert AlreadyRecorded();
        if (!verifier.verifyProof(a, b, c, pub)) revert BadProof();
        audits[pub[0]] = Audit(msg.sender, uint64(pub[1]), uint128(pub[2]), uint64(block.timestamp));
        count += 1;
        emit FeeAudited(pub[0], msg.sender, uint64(pub[1]), uint128(pub[2]));
    }
}
