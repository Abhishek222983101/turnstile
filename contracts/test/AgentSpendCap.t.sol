// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {AgentSpendCap} from "../src/AgentSpendCap.sol";

interface Vm { function etch(address, bytes calldata) external; function prank(address) external; function expectRevert(bytes4) external; function warp(uint256) external; }
contract MockKeys2 {
    bool public notRegistered; bool public notProven; // storage defaults (zero) = registered and proven (etch copies code, not storage)
    function pqcKeyStatus(address) external view returns (bool, uint8, bytes memory, bool) { return (!notRegistered, 1, notRegistered ? bytes("") : bytes(hex"c0ffee"), !notProven); }
}
contract NoPqcKeys { function pqcKeyStatus(address) external pure returns (bool, uint8, bytes memory, bool) { return (false, 0, bytes(""), false); } }

contract AgentSpendCapTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant KEYS = 0x0000000000000000000000000000000000000a02;
    AgentSpendCap c; bytes32 constant AGENT = keccak256("agent"); bytes32 constant S1 = keccak256("seller1"); bytes32 constant S2 = keccak256("seller2");
    address constant OWNER = address(0xA11CE); address constant OTHER = address(0xB0B);
    function setUp() public { vm.etch(KEYS, address(new MockKeys2()).code); c = new AgentSpendCap(); vm.warp(1_000); }
    function _set(bytes32[] memory s) internal { vm.prank(OWNER); c.setPolicy(AGENT, 150_000, 400_000, 0, s); }

    function test_no_policy_means_no_limit() public view { (bool ok, string memory r) = c.check(AGENT, S1, 99e12, 0); require(ok && keccak256(bytes(r)) == keccak256("no_policy")); }
    function test_per_call_cap() public { _set(new bytes32[](0)); (bool ok, string memory r) = c.check(AGENT, S1, 150_001, 0); require(!ok && keccak256(bytes(r)) == keccak256("cap_exceeded")); (ok,) = c.check(AGENT, S1, 150_000, 0); require(ok); }
    function test_daily_cap_counts_what_was_already_spent() public { _set(new bytes32[](0)); (bool ok,) = c.check(AGENT, S1, 120_000, 300_000); require(!ok); (ok,) = c.check(AGENT, S1, 100_000, 300_000); require(ok); }
    function test_seller_allow_list() public { bytes32[] memory s = new bytes32[](1); s[0] = S1; _set(s); (bool ok,) = c.check(AGENT, S1, 1, 0); require(ok); (bool ok2, string memory r) = c.check(AGENT, S2, 1, 0); require(!ok2 && keccak256(bytes(r)) == keccak256("cap_seller")); }
    function test_a_new_allow_list_replaces_the_old_one() public {
        bytes32[] memory a = new bytes32[](1); a[0] = S1; _set(a);
        bytes32[] memory b = new bytes32[](1); b[0] = S2; _set(b);
        (bool ok,) = c.check(AGENT, S1, 1, 0); require(!ok, "S1 must be gone"); (ok,) = c.check(AGENT, S2, 1, 0); require(ok);
    }
    function test_revoke_and_expiry() public {
        vm.prank(OWNER); c.setPolicy(AGENT, 1000, 5000, 2_000, new bytes32[](0));
        vm.warp(2_001); (bool ok, string memory r) = c.check(AGENT, S1, 1, 0); require(!ok && keccak256(bytes(r)) == keccak256("cap_expired"));
        vm.warp(1_500); (ok,) = c.check(AGENT, S1, 1, 0); require(ok);
        vm.prank(OWNER); c.revoke(AGENT); (ok, r) = c.check(AGENT, S1, 1, 0); require(!ok && keccak256(bytes(r)) == keccak256("cap_revoked"));
    }
    function test_only_the_owner_can_change_or_revoke() public {
        _set(new bytes32[](0));
        vm.prank(OTHER); vm.expectRevert(AgentSpendCap.NotOwner.selector); c.setPolicy(AGENT, 1, 1, 0, new bytes32[](0));
        vm.prank(OTHER); vm.expectRevert(AgentSpendCap.NotOwner.selector); c.revoke(AGENT);
    }
    function test_a_classical_only_key_cannot_set_a_policy() public {
        vm.etch(KEYS, address(new NoPqcKeys()).code);
        vm.prank(OWNER); vm.expectRevert(AgentSpendCap.PqcKeyRequired.selector); c.setPolicy(AGENT, 1, 2, 0, new bytes32[](0));
    }
    function test_bad_policies_are_refused() public { vm.prank(OWNER); vm.expectRevert(AgentSpendCap.BadPolicy.selector); c.setPolicy(AGENT, 500, 100, 0, new bytes32[](0)); }
}
