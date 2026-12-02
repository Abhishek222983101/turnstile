// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// QoreChain post-quantum precompiles (active on qorechain-diana, EVM chain id 9800).
interface IQorePQC {
    /// ML-DSA-87 (FIPS 204): 2592-byte key, 4627-byte signature.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool valid);
    /// The ML-DSA-87 key an account registered on chain.
    function pqcKeyStatus(address account) external view returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title TurnstileReceipts
/// @notice Verifies, inside the EVM, that a rollup batch was anchored by the rollup creator's ML-DSA-87 key, and records it.
/// The anchor signature is checked with the chain's own `pqcVerify` precompile against the key the creator registered on chain
/// (read with `pqcKeyStatus` on every call, so a rotated key is picked up). The message that was signed is REBUILT here from the
/// receipt fields (QoreChain multilayer anchor, v2), so a caller cannot pair a valid signature with a different state root.
/// Anyone can call `verify` (free, a view) or `verifyAndRecord` (a transaction that stores the verified anchor).
contract TurnstileReceipts {
    IQorePQC internal constant PQC_VERIFY = IQorePQC(0x0000000000000000000000000000000000000a01);
    IQorePQC internal constant PQC_KEYS = IQorePQC(0x0000000000000000000000000000000000000a02);
    string internal constant ANCHOR_DOMAIN_V2 = "qorechain-multilayer-anchor-v2";

    /// The QoreChain account whose registered ML-DSA-87 key signs the anchors (the rollup creator).
    address public immutable creator;

    struct Anchored { bytes32 stateRoot; uint64 transactionCount; uint64 recordedAt; address recordedBy; }
    mapping(bytes32 => Anchored) public anchored; // key = keccak256(rollupId, batchIndex)
    uint256 public recordedCount;

    event AnchorVerified(string rollupId, uint64 indexed batchIndex, bytes32 stateRoot, uint64 transactionCount, address indexed recordedBy);

    error CreatorKeyNotRegistered();
    error CreatorKeyNotProven();
    error BadPqcSignature();
    error AlreadyRecorded();

    constructor(address creator_) { creator = creator_; }

    /// The key slot of a batch.
    function batchKey(string calldata rollupId, uint64 batchIndex) public pure returns (bytes32) { return keccak256(abi.encodePacked(rollupId, batchIndex)); }

    /// The exact bytes the creator signs for an anchor (domain, then length-prefixed fields; lengths and numbers are 8-byte big-endian).
    function anchorMessage(
        string calldata chainId, string calldata layerId, uint64 layerHeight, bytes32 stateRoot,
        bytes calldata validatorSetHash, uint64 transactionCount, bytes calldata compressedStateProof
    ) public pure returns (bytes memory) {
        return abi.encodePacked(
            ANCHOR_DOMAIN_V2,
            uint64(bytes(chainId).length), chainId,
            uint64(bytes(layerId).length), layerId,
            layerHeight,
            uint64(32), stateRoot,
            uint64(validatorSetHash.length), validatorSetHash,
            transactionCount,
            uint64(compressedStateProof.length), compressedStateProof
        );
    }

    /// The creator's key as the chain sees it.
    function creatorKey() public view returns (bool registered, uint8 algorithmId, bool proven, uint256 pubkeyBytes) {
        bytes memory pk;
        (registered, algorithmId, pk, proven) = PQC_KEYS.pqcKeyStatus(creator);
        pubkeyBytes = pk.length;
    }

    /// True when `signature` is the creator's ML-DSA-87 signature over the anchor of these fields. A pure read: free to call.
    function verify(
        string calldata chainId, string calldata layerId, uint64 layerHeight, bytes32 stateRoot,
        bytes calldata validatorSetHash, uint64 transactionCount, bytes calldata compressedStateProof, bytes calldata signature
    ) public view returns (bool) {
        (bool registered,, bytes memory pubkey, bool proven) = PQC_KEYS.pqcKeyStatus(creator);
        if (!registered || pubkey.length == 0) revert CreatorKeyNotRegistered();
        if (!proven) revert CreatorKeyNotProven();
        return PQC_VERIFY.pqcVerify(pubkey, signature, anchorMessage(chainId, layerId, layerHeight, stateRoot, validatorSetHash, transactionCount, compressedStateProof));
    }

    /// Verify and store the anchor of `rollupId` batch `batchIndex`. Reverts if the signature is not the creator's.
    function verifyAndRecord(
        string calldata rollupId, uint64 batchIndex,
        string calldata chainId, string calldata layerId, uint64 layerHeight, bytes32 stateRoot,
        bytes calldata validatorSetHash, uint64 transactionCount, bytes calldata compressedStateProof, bytes calldata signature
    ) external {
        bytes32 k = batchKey(rollupId, batchIndex);
        if (anchored[k].recordedAt != 0) revert AlreadyRecorded();
        if (!verify(chainId, layerId, layerHeight, stateRoot, validatorSetHash, transactionCount, compressedStateProof, signature)) revert BadPqcSignature();
        anchored[k] = Anchored(stateRoot, transactionCount, uint64(block.timestamp), msg.sender);
        recordedCount += 1;
        emit AnchorVerified(rollupId, batchIndex, stateRoot, transactionCount, msg.sender);
    }
}
