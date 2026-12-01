// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// QoreChain PQC precompiles (docs.qorechain.io/developer-guide/evm-precompiles).
/// pqcVerify lives at 0x…0a01, pqcKeyStatus at 0x…0a02. Both are active on the
/// qorechain-diana testnet. Typed calls revert on the empty return data an
/// inactive precompile address gives, which is the safe outcome.
interface IQorePQC {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}
