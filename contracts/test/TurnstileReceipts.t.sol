// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {TurnstileReceipts} from "../src/TurnstileReceipts.sol";

interface Vm { function etch(address, bytes calldata) external; function expectRevert(bytes4) external; function warp(uint256) external; }

/// Stand-ins for the chain's precompiles (the real ones exist only on QoreChain): the key registry and the verifier.
contract MockKeys {
    // vm.etch copies code, not storage, so the defaults (zero) must mean "registered and proven"
    bool public notRegistered; bool public notProven;
    function set(bool nr, bool np) external { notRegistered = nr; notProven = np; }
    function pqcKeyStatus(address) external view returns (bool, uint8, bytes memory, bool) { return (!notRegistered, 1, notRegistered ? bytes("") : bytes(hex"c0ffee"), !notProven); }
}
contract MockVerify {
    /// "valid" when the signature is the 3 bytes 0xa11ce5 and the message is the exact expected anchor message (set by the test).
    bytes32 public expectMsg;
    function expect(bytes32 h) external { expectMsg = h; }
    function pqcVerify(bytes calldata, bytes calldata sig, bytes calldata message) external view returns (bool) { return keccak256(sig) == keccak256(hex"a11ce5") && keccak256(message) == expectMsg; }
}

contract TurnstileReceiptsTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant KEYS = 0x0000000000000000000000000000000000000a02;
    TurnstileReceipts r;
    // batch 0 of rollup turnstile-1 on qorechain-diana: the real receipt fields (receipts/batch-0.json)
    string constant CHAIN = "qorechain-diana"; string constant LAYER = "turnstile-1";
    bytes32 constant ROOT = 0x463c663ff8b7014d661e0e8ea4501ab2ca3d28d1013a48ec94c8822a7f96b0c7;
    // keccak256 of the 144 bytes the @qorechain/rdk SDK builds (anchorSignBytesV2) for those fields
    bytes32 constant SDK_MESSAGE_HASH = 0x7c9d477dafe860a346be94698ca387285f7087cca3f0fc32019ed70b721d1840;

    function setUp() public {
        vm.etch(VERIFY, address(new MockVerify()).code); vm.etch(KEYS, address(new MockKeys()).code);
        r = new TurnstileReceipts(address(0xADEde47EffCa084BfE3f809c409D522719f3F7Dd));
    }

    function test_anchorMessage_matches_the_sdk_byte_for_byte() public view {
        bytes memory m = r.anchorMessage(CHAIN, LAYER, 0, ROOT, "", 4, "");
        require(m.length == 144, "length");
        require(keccak256(m) == SDK_MESSAGE_HASH, "message differs from the SDK's anchorSignBytesV2");
    }
    function test_valid_signature_verifies_and_is_recorded() public {
        MockVerify(VERIFY).expect(SDK_MESSAGE_HASH);
        require(r.verify(CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5"), "should verify");
        r.verifyAndRecord("turnstile-1", 0, CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5");
        (bytes32 sr, uint64 n,,) = r.anchored(r.batchKey("turnstile-1", 0));
        require(sr == ROOT && n == 4 && r.recordedCount() == 1, "recorded");
    }
    function test_a_different_state_root_cannot_borrow_a_valid_signature() public {
        MockVerify(VERIFY).expect(SDK_MESSAGE_HASH);
        bytes32 other = bytes32(uint256(ROOT) ^ 1);
        require(!r.verify(CHAIN, LAYER, 0, other, "", 4, "", hex"a11ce5"), "must not verify a tampered root");
        vm.expectRevert(TurnstileReceipts.BadPqcSignature.selector);
        r.verifyAndRecord("turnstile-1", 0, CHAIN, LAYER, 0, other, "", 4, "", hex"a11ce5");
    }
    function test_wrong_signature_is_rejected() public {
        MockVerify(VERIFY).expect(SDK_MESSAGE_HASH);
        vm.expectRevert(TurnstileReceipts.BadPqcSignature.selector);
        r.verifyAndRecord("turnstile-1", 0, CHAIN, LAYER, 0, ROOT, "", 4, "", hex"deadbeef");
    }
    function test_a_batch_is_recorded_once() public {
        MockVerify(VERIFY).expect(SDK_MESSAGE_HASH);
        r.verifyAndRecord("turnstile-1", 0, CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5");
        vm.expectRevert(TurnstileReceipts.AlreadyRecorded.selector);
        r.verifyAndRecord("turnstile-1", 0, CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5");
    }
    function test_unregistered_or_unproven_creator_key_is_refused() public {
        MockKeys(KEYS).set(true, true);
        vm.expectRevert(TurnstileReceipts.CreatorKeyNotRegistered.selector);
        r.verify(CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5");
        MockKeys(KEYS).set(false, true);
        vm.expectRevert(TurnstileReceipts.CreatorKeyNotProven.selector);
        r.verify(CHAIN, LAYER, 0, ROOT, "", 4, "", hex"a11ce5");
    }
}
