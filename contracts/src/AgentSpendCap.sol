// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

interface IQorePQCKeys {
    function pqcKeyStatus(address account) external view returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title AgentSpendCap
/// @notice On-chain spending limits for AI agents that pay with Turnstile. An agent is a rollup account (its 32-byte id). An owner sets
/// a per-call cap, a rolling 24 h cap, an expiry and an allow-list of sellers (rollup account ids), and can revoke it at any time.
/// The Turnstile facilitator reads this contract on every payment and refuses one that breaks the policy (`cap_exceeded`, `cap_seller`,
/// `cap_revoked`, `cap_expired`), so the limit is held by the chain, not by the agent's own code.
/// QoreChain control: only an owner whose ML-DSA-87 key is registered AND proven on chain (precompile 0x0a02) can create or change a
/// policy, so a policy cannot be set by a classical-only key.
contract AgentSpendCap {
    IQorePQCKeys internal constant PQC_KEYS = IQorePQCKeys(0x0000000000000000000000000000000000000a02);

    struct Policy { address owner; uint128 perCallUqor; uint128 dailyUqor; uint64 expiresAt; bool revoked; bool exists; }
    mapping(bytes32 => Policy) internal _policy;
    mapping(bytes32 => uint256) public listVersion;                        // bumped on every setPolicy, so a new allow-list fully replaces the old one
    mapping(bytes32 => mapping(uint256 => mapping(bytes32 => bool))) internal _allowed; // agent => version => seller => allowed
    mapping(bytes32 => uint256) public sellerCount;                    // 0 = any seller
    uint256 public policyCount;

    event PolicySet(bytes32 indexed agent, address indexed owner, uint128 perCallUqor, uint128 dailyUqor, uint64 expiresAt, uint256 sellers);
    event PolicyRevoked(bytes32 indexed agent, address indexed owner);

    error PqcKeyRequired();
    error NotOwner();
    error BadPolicy();

    modifier pqOwner() {
        (bool registered,, bytes memory pk, bool proven) = PQC_KEYS.pqcKeyStatus(msg.sender);
        if (!registered || !proven || pk.length == 0) revert PqcKeyRequired();
        _;
    }

    /// Create or replace the policy of `agent`. The first caller owns it; only the owner can change it afterwards.
    function setPolicy(bytes32 agent, uint128 perCallUqor, uint128 dailyUqor, uint64 expiresAt, bytes32[] calldata sellers) external pqOwner {
        Policy storage p = _policy[agent];
        if (p.exists && p.owner != msg.sender) revert NotOwner();
        if (perCallUqor == 0 || dailyUqor < perCallUqor || (expiresAt != 0 && expiresAt <= block.timestamp)) revert BadPolicy();
        if (!p.exists) { policyCount += 1; }
        uint256 v = ++listVersion[agent]; // the allow-list is replaced, not merged
        p.owner = msg.sender; p.perCallUqor = perCallUqor; p.dailyUqor = dailyUqor; p.expiresAt = expiresAt; p.revoked = false; p.exists = true;
        for (uint256 i = 0; i < sellers.length; i++) _allowed[agent][v][sellers[i]] = true;
        sellerCount[agent] = sellers.length;
        emit PolicySet(agent, msg.sender, perCallUqor, dailyUqor, expiresAt, sellers.length);
    }

    function sellerAllowed(bytes32 agent, bytes32 seller) external view returns (bool) { return _allowed[agent][listVersion[agent]][seller]; }

    function revoke(bytes32 agent) external pqOwner {
        Policy storage p = _policy[agent];
        if (!p.exists || p.owner != msg.sender) revert NotOwner();
        p.revoked = true;
        emit PolicyRevoked(agent, msg.sender);
    }

    function policyOf(bytes32 agent) external view returns (address owner, uint128 perCallUqor, uint128 dailyUqor, uint64 expiresAt, bool revoked, bool exists, uint256 sellers) {
        Policy storage p = _policy[agent];
        return (p.owner, p.perCallUqor, p.dailyUqor, p.expiresAt, p.revoked, p.exists, sellerCount[agent]);
    }

    /// Would a payment of `amountUqor` from `agent` to `seller` be allowed, given what the agent already spent in the last 24 h?
    /// No policy means no limit. Returns a machine-readable reason when refused.
    function check(bytes32 agent, bytes32 seller, uint256 amountUqor, uint256 spent24hUqor) external view returns (bool ok, string memory reason) {
        Policy storage p = _policy[agent];
        if (!p.exists) return (true, "no_policy");
        if (p.revoked) return (false, "cap_revoked");
        if (p.expiresAt != 0 && block.timestamp > p.expiresAt) return (false, "cap_expired");
        if (amountUqor > p.perCallUqor) return (false, "cap_exceeded");
        if (spent24hUqor + amountUqor > p.dailyUqor) return (false, "cap_exceeded");
        if (sellerCount[agent] != 0 && !_allowed[agent][listVersion[agent]][seller]) return (false, "cap_seller");
        return (true, "ok");
    }
}
