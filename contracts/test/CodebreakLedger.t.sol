// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CodebreakLedger} from "../src/CodebreakLedger.sol";
import {IQorePQC} from "../src/interfaces/IQorePQC.sol";

/// Stand-in for the QoreChain PQC precompiles: ML-DSA-87 cannot run in the
/// local EVM, so the mock accepts exactly the (pubkey, signature, message)
/// triples the test approves. Live verification is checked on the testnet.
contract MockPQC is IQorePQC {
    mapping(bytes32 => bool) public ok;
    mapping(address => bytes) public keyOf;
    mapping(address => bool) public proven;

    function approve(bytes calldata pk, bytes calldata sig, bytes calldata m) external {
        ok[keccak256(abi.encode(pk, sig, m))] = true;
    }

    function setKey(address a, bytes calldata pk, bool p) external {
        keyOf[a] = pk;
        proven[a] = p;
    }

    function pqcVerify(bytes calldata pk, bytes calldata sig, bytes calldata m) external view returns (bool) {
        return ok[keccak256(abi.encode(pk, sig, m))];
    }

    function pqcKeyStatus(address a) external view returns (bool, uint8, bytes memory, bool) {
        bytes memory k = keyOf[a];
        return (k.length > 0, k.length > 0 ? 1 : 0, k, proven[a]);
    }
}

contract CodebreakLedgerTest is Test {
    CodebreakLedger ledger;
    MockPQC pqc;
    bytes32 constant T = keccak256("CBK-301");
    address sponsor = address(0x5905);
    address desk = address(0xDE5C);
    address pi = address(0xB1);
    address outsider = address(0xEE);
    bytes piKey = hex"aa11";
    bytes sig = hex"5151";

    function setUp() public {
        pqc = new MockPQC();
        ledger = new CodebreakLedger(pqc, pqc);
        vm.prank(sponsor);
        ledger.createTrial(T, "CBK-301", desk);
        vm.prank(sponsor);
        ledger.enrolInvestigator(T, pi, 2, "Site 02");
        pqc.setKey(pi, piKey, true);

        uint32[] memory s = new uint32[](3);
        bytes[] memory e = new bytes[](3);
        for (uint32 i = 0; i < 3; i++) {
            s[i] = 2017 + i;
            e[i] = abi.encodePacked("envelope-", i);
        }
        vm.startPrank(desk);
        ledger.postEnvelopes(T, s, e);
        ledger.lock(T);
        vm.stopPrank();
    }

    function _approve(uint32 subject, string memory reason) internal {
        pqc.approve(piKey, sig, ledger.breakMessage(T, subject, pi, reason, ledger.nonces(pi)));
    }

    function test_breakRecordsAndCounts() public {
        _approve(2017, "anaphylaxis");
        vm.prank(desk);
        ledger.breakCode(T, 2017, pi, "anaphylaxis", sig, hex"beef");
        (address who, uint64 at, bytes32 rh,) = ledger.breaks(T, 2017);
        assertEq(who, pi);
        assertGt(at, 0);
        assertEq(rh, keccak256(hex"beef"));
        (,,, uint32 broken,,) = ledger.trials(T);
        assertEq(broken, 1);
        assertEq(ledger.nonces(pi), 1);
    }

    function test_onceOnly() public {
        test_breakRecordsAndCounts();
        _approve(2017, "again");
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.AlreadyBroken.selector);
        ledger.breakCode(T, 2017, pi, "again", sig, hex"beef");
    }

    function test_badSignatureReverts() public {
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.BadSignature.selector);
        ledger.breakCode(T, 2018, pi, "anaphylaxis", hex"0bad", hex"beef");
    }

    function test_signatureBoundToSubjectAndReason() public {
        _approve(2017, "anaphylaxis");
        vm.startPrank(desk);
        vm.expectRevert(CodebreakLedger.BadSignature.selector);
        ledger.breakCode(T, 2018, pi, "anaphylaxis", sig, hex"beef");
        vm.expectRevert(CodebreakLedger.BadSignature.selector);
        ledger.breakCode(T, 2017, pi, "curiosity", sig, hex"beef");
        vm.stopPrank();
    }

    function test_replayAfterUseFails() public {
        test_breakRecordsAndCounts();
        // same signature for another subject at the old nonce no longer matches
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.BadSignature.selector);
        ledger.breakCode(T, 2018, pi, "anaphylaxis", sig, hex"beef");
    }

    function test_onlyDeskReleases() public {
        _approve(2017, "anaphylaxis");
        vm.prank(outsider);
        vm.expectRevert(CodebreakLedger.NotDesk.selector);
        ledger.breakCode(T, 2017, pi, "anaphylaxis", sig, hex"beef");
    }

    function test_onlyEnrolledInvestigator() public {
        pqc.setKey(outsider, piKey, true);
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.NotInvestigator.selector);
        ledger.breakCode(T, 2017, outsider, "x", sig, hex"beef");
    }

    function test_requiresProofOfPossession() public {
        pqc.setKey(pi, piKey, false);
        _approve(2017, "anaphylaxis");
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.PossessionNotProven.selector);
        ledger.breakCode(T, 2017, pi, "anaphylaxis", sig, hex"beef");
    }

    function test_noKeyRegistered() public {
        pqc.setKey(pi, "", false);
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.NoPqKey.selector);
        ledger.breakCode(T, 2017, pi, "anaphylaxis", sig, hex"beef");
    }

    function test_noEnvelopesAfterLock() public {
        uint32[] memory s = new uint32[](1);
        bytes[] memory e = new bytes[](1);
        s[0] = 99;
        e[0] = hex"01";
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.Locked.selector);
        ledger.postEnvelopes(T, s, e);
    }

    function test_otherSiteRefused() public {
        uint32[] memory s = new uint32[](1);
        bytes[] memory e = new bytes[](1);
        // a fresh trial with a site-05 subject
        bytes32 T2 = keccak256("CBK-302");
        vm.prank(sponsor);
        ledger.createTrial(T2, "CBK-302", desk);
        vm.prank(sponsor);
        ledger.enrolInvestigator(T2, pi, 2, "Site 02");
        s[0] = 5001;
        e[0] = hex"01";
        vm.startPrank(desk);
        ledger.postEnvelopes(T2, s, e);
        ledger.lock(T2);
        vm.expectRevert(CodebreakLedger.OtherSite.selector);
        ledger.breakCode(T2, 5001, pi, "x", sig, hex"beef");
        vm.stopPrank();
    }

    function test_unknownSubject() public {
        vm.prank(desk);
        vm.expectRevert(CodebreakLedger.NoEnvelope.selector);
        ledger.breakCode(T, 2005, pi, "x", sig, hex"beef");
    }

    function test_onlySponsorEnrols() public {
        vm.prank(outsider);
        vm.expectRevert(CodebreakLedger.NotSponsor.selector);
        ledger.enrolInvestigator(T, outsider, 2, "rogue");
    }

    /// Invariant-style: broken never exceeds subjects, whatever order of breaks.
    function testFuzz_brokenNeverExceedsSubjects(uint8 tries) public {
        for (uint8 i = 0; i < tries % 6; i++) {
            uint32 subject = 2017 + (i % 3);
            (, uint64 at,,) = ledger.breaks(T, subject);
            _approve(subject, "r");
            vm.prank(desk);
            if (at != 0) vm.expectRevert(CodebreakLedger.AlreadyBroken.selector);
            ledger.breakCode(T, subject, pi, "r", sig, hex"beef");
        }
        (,, uint32 subjects, uint32 broken,,) = ledger.trials(T);
        assertLe(broken, subjects);
    }
}
