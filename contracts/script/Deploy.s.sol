// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {MercuriusRegistry} from "../src/MercuriusRegistry.sol";

contract Deploy is Script {
    function run() external returns (MercuriusRegistry reg) {
        uint256 pk = vm.envUint("DEPLOYER_PK");
        address agent = vm.envAddress("AGENT_WALLET");
        console.log("Deploying MercuriusRegistry");
        console.log("  Deployer:", vm.addr(pk));
        console.log("  Agent:", agent);
        vm.startBroadcast(pk);
        reg = new MercuriusRegistry(agent);
        vm.stopBroadcast();
        console.log("Deployed at:", address(reg));
    }
}
