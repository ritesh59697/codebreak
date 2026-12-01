// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {IQorePQC} from "./interfaces/IQorePQC.sol";

/// @title CodebreakLedger
/// @notice Emergency unblinding for blinded clinical trials, on QoreChain.
///
/// At randomisation the sponsor's unblinding desk seals each subject's treatment
/// arm into a QoreSeal envelope (ML-KEM-1024 + X25519) addressed to the desk and
/// the DSMB, and posts it here. Investigators cannot open any of them.
///
/// In an emergency an enrolled investigator signs a break request with their
/// ML-DSA-87 key. The desk re-seals that one subject's arm to the investigator's
/// registered ML-KEM-1024 key and calls `breakCode`. This contract reads the
/// investigator's registered ML-DSA-87 key from the chain (pqcKeyStatus),
/// verifies the signature (pqcVerify), and records the break publicly. Each
/// subject's code can be broken once. Every break is visible to the sponsor,
/// the DSMB, regulators and anyone else.
///
/// What this does not do: the desk's key can still open every envelope off
/// chain. The ledger makes each release by the desk visible and
/// investigator-authorised; it does not remove trust in the desk.
contract CodebreakLedger {
    /// Domain tag of the message an investigator signs.
    bytes public constant BREAK_DOMAIN = "codebreak:break:v1";

    IQorePQC public immutable pqcVerifier;
    IQorePQC public immutable pqcKeys;

    struct Trial {
        address sponsor; // creates the trial and enrols investigators
        address desk; // posts envelopes and releases codes
        uint32 subjects; // envelopes posted
        uint32 broken; // codes broken
        bool locked; // randomisation closed: no more envelopes
        string name;
    }

    struct Break {
        address investigator;
        uint64 at;
        bytes32 resealedHash;
        string reason;
    }

    mapping(bytes32 => Trial) public trials;
    /// trial => subject number => keccak256 of the sealed envelope
    mapping(bytes32 => mapping(uint32 => bytes32)) public envelopeHash;
    /// trial => investigator => site code (0 = not enrolled). Subject numbers
    /// carry their site: subject = site * 1000 + sequence.
    mapping(bytes32 => mapping(address => uint16)) public investigatorSite;
    /// trial => subject number => break record (at == 0 when sealed)
    mapping(bytes32 => mapping(uint32 => Break)) public breaks;
    /// investigator => next nonce for a break request
    mapping(address => uint256) public nonces;

    event TrialCreated(bytes32 indexed trial, string name, address sponsor, address desk);
    event InvestigatorEnrolled(bytes32 indexed trial, address indexed investigator, uint16 site, string label);
    event EnvelopeSealed(bytes32 indexed trial, uint32 indexed subject, bytes32 envelopeHash, bytes envelope);
    event TrialLocked(bytes32 indexed trial, uint32 subjects);
    event CodeBroken(
        bytes32 indexed trial,
        uint32 indexed subject,
        address indexed investigator,
        string reason,
        bytes32 resealedHash,
        bytes resealed
    );

    error NotSponsor();
    error NotDesk();
    error TrialExists();
    error NoTrial();
    error Locked();
    error NotLocked();
    error EnvelopeExists(uint32 subject);
    error LengthMismatch();
    error EmptyEnvelope();
    error NoEnvelope();
    error NotInvestigator();
    error OtherSite();
    error BadSite();
    error AlreadyBroken();
    error NoPqKey();
    error PossessionNotProven();
    error BadSignature();

    constructor(IQorePQC verifier, IQorePQC keys) {
        pqcVerifier = verifier;
        pqcKeys = keys;
    }

    // ---------------------------------------------------------------- setup

    function createTrial(bytes32 trial, string calldata name, address desk) external {
        if (trials[trial].sponsor != address(0)) revert TrialExists();
        trials[trial] = Trial({sponsor: msg.sender, desk: desk, subjects: 0, broken: 0, locked: false, name: name});
        emit TrialCreated(trial, name, msg.sender, desk);
    }

    function enrolInvestigator(bytes32 trial, address investigator, uint16 site, string calldata label) external {
        if (trials[trial].sponsor != msg.sender) revert NotSponsor();
        if (site == 0) revert BadSite();
        investigatorSite[trial][investigator] = site;
        emit InvestigatorEnrolled(trial, investigator, site, label);
    }

    /// Post sealed code-break envelopes. The ciphertext goes into the event log
    /// so every party can fetch it from the chain; only its hash is stored.
    function postEnvelopes(bytes32 trial, uint32[] calldata subjects, bytes[] calldata envelopes) external {
        Trial storage t = _trial(trial);
        if (t.desk != msg.sender) revert NotDesk();
        if (t.locked) revert Locked();
        if (subjects.length != envelopes.length) revert LengthMismatch();
        for (uint256 i = 0; i < subjects.length; i++) {
            if (envelopes[i].length == 0) revert EmptyEnvelope();
            if (envelopeHash[trial][subjects[i]] != bytes32(0)) revert EnvelopeExists(subjects[i]);
            bytes32 h = keccak256(envelopes[i]);
            envelopeHash[trial][subjects[i]] = h;
            emit EnvelopeSealed(trial, subjects[i], h, envelopes[i]);
        }
        t.subjects += uint32(subjects.length);
    }

    function lock(bytes32 trial) external {
        Trial storage t = _trial(trial);
        if (t.desk != msg.sender) revert NotDesk();
        t.locked = true;
        emit TrialLocked(trial, t.subjects);
    }

    // ---------------------------------------------------------------- break

    /// The exact bytes an investigator signs with ML-DSA-87.
    function breakMessage(bytes32 trial, uint32 subject, address investigator, string calldata reason, uint256 nonce)
        public
        view
        returns (bytes memory)
    {
        return abi.encodePacked(
            BREAK_DOMAIN, block.chainid, address(this), trial, subject, investigator, keccak256(bytes(reason)), nonce
        );
    }

    /// Record an emergency unblinding, authorised by the investigator's
    /// ML-DSA-87 signature and released by the desk as an envelope sealed to
    /// the investigator.
    function breakCode(
        bytes32 trial,
        uint32 subject,
        address investigator,
        string calldata reason,
        bytes calldata signature,
        bytes calldata resealed
    ) external {
        Trial storage t = _trial(trial);
        if (t.desk != msg.sender) revert NotDesk();
        if (!t.locked) revert NotLocked();
        if (envelopeHash[trial][subject] == bytes32(0)) revert NoEnvelope();
        uint16 site = investigatorSite[trial][investigator];
        if (site == 0) revert NotInvestigator();
        if (subject / 1000 != site) revert OtherSite();
        if (breaks[trial][subject].at != 0) revert AlreadyBroken();
        if (resealed.length == 0) revert EmptyEnvelope();

        (bool registered,, bytes memory pubkey, bool proven) = pqcKeys.pqcKeyStatus(investigator);
        if (!registered || pubkey.length == 0) revert NoPqKey();
        if (!proven) revert PossessionNotProven();

        uint256 nonce = nonces[investigator];
        if (!pqcVerifier.pqcVerify(pubkey, signature, breakMessage(trial, subject, investigator, reason, nonce))) {
            revert BadSignature();
        }
        nonces[investigator] = nonce + 1;

        bytes32 rh = keccak256(resealed);
        breaks[trial][subject] = Break({investigator: investigator, at: uint64(block.timestamp), resealedHash: rh, reason: reason});
        t.broken += 1;
        emit CodeBroken(trial, subject, investigator, reason, rh, resealed);
    }

    function _trial(bytes32 trial) private view returns (Trial storage t) {
        t = trials[trial];
        if (t.sponsor == address(0)) revert NoTrial();
    }
}
