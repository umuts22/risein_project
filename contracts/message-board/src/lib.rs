#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Env, String, Address, log};

/// Storage keys for the contract data
#[contracttype]
pub enum DataKey {
    /// Stores a message for a specific user address
    Message(Address),
    /// Stores the total count of messages
    MessageCount,
}

/// The MessageBoard contract allows users to store and retrieve messages on the Stellar blockchain.
#[contract]
pub struct MessageBoardContract;

#[contractimpl]
impl MessageBoardContract {
    /// Set a message for the calling user.
    /// The message is stored on-chain, associated with the user's address.
    pub fn set_message(env: Env, user: Address, message: String) {
        // Verify the user is the one calling this function
        user.require_auth();

        // Store the message associated with the user's address
        env.storage().persistent().set(&DataKey::Message(user.clone()), &message);

        // Update total message count
        let mut count: u32 = env.storage().persistent().get(&DataKey::MessageCount).unwrap_or(0);
        count += 1;
        env.storage().persistent().set(&DataKey::MessageCount, &count);

        log!(&env, "Message set by user: {}", user);
    }

    /// Get the message stored by a specific user.
    /// Returns the message string, or an empty string if no message exists.
    pub fn get_message(env: Env, user: Address) -> String {
        env.storage()
            .persistent()
            .get(&DataKey::Message(user))
            .unwrap_or(String::from_str(&env, ""))
    }

    /// Get the total number of messages stored in the contract.
    pub fn get_message_count(env: Env) -> u32 {
        env.storage()
            .persistent()
            .get(&DataKey::MessageCount)
            .unwrap_or(0)
    }
}

/// Unit tests for the MessageBoard contract
#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::Env;

    #[test]
    fn test_set_and_get_message() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(MessageBoardContract, ());
        let client = MessageBoardContractClient::new(&env, &contract_id);

        let user = Address::generate(&env);
        let message = String::from_str(&env, "Hello, Stellar!");

        // Set message
        client.set_message(&user, &message);

        // Get message and verify
        let stored_message = client.get_message(&user);
        assert_eq!(stored_message, message);
    }

    #[test]
    fn test_get_empty_message() {
        let env = Env::default();
        let contract_id = env.register(MessageBoardContract, ());
        let client = MessageBoardContractClient::new(&env, &contract_id);

        let user = Address::generate(&env);
        let result = client.get_message(&user);
        assert_eq!(result, String::from_str(&env, ""));
    }

    #[test]
    fn test_message_count() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(MessageBoardContract, ());
        let client = MessageBoardContractClient::new(&env, &contract_id);

        assert_eq!(client.get_message_count(), 0);

        let user1 = Address::generate(&env);
        let user2 = Address::generate(&env);

        client.set_message(&user1, &String::from_str(&env, "Message 1"));
        assert_eq!(client.get_message_count(), 1);

        client.set_message(&user2, &String::from_str(&env, "Message 2"));
        assert_eq!(client.get_message_count(), 2);
    }

    #[test]
    fn test_update_message() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(MessageBoardContract, ());
        let client = MessageBoardContractClient::new(&env, &contract_id);

        let user = Address::generate(&env);

        client.set_message(&user, &String::from_str(&env, "First message"));
        client.set_message(&user, &String::from_str(&env, "Updated message"));

        let result = client.get_message(&user);
        assert_eq!(result, String::from_str(&env, "Updated message"));
    }
}
