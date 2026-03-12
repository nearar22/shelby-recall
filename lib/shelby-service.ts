import { ShelbyNodeClient } from '@shelby-protocol/sdk/node';
import { Network, Account, Ed25519Account, Ed25519PrivateKey } from '@aptos-labs/ts-sdk';

export interface MemoryEntry {
  agent_id: string;
  wallet_address: string;
  interaction: {
    prompt: string;
    response: string;
    timestamp: number;
  };
  metadata?: Record<string, any>;
}

export interface StoreResult {
  success: boolean;
  blobName: string;
  accountAddress: string;
  timestamp: number;
}

class ShelbyMemoryService {
  private client: ShelbyNodeClient;
  private account: Ed25519Account | ReturnType<typeof Account.generate>;
  private isConfigured: boolean = false;

  constructor() {
    const apiKey = process.env.SHELBY_API_KEY;
    const privateKey = process.env.APTOS_PRIVATE_KEY;

    // Initialize client
    this.client = new ShelbyNodeClient({
      network: Network.TESTNET,
      apiKey: apiKey || "aptoslabs_default",
    });

    // Set up account
    if (privateKey) {
      // Use existing account
      this.account = new Ed25519Account({
        privateKey: new Ed25519PrivateKey(privateKey),
      });
      this.isConfigured = true;
    } else {
      // Generate a new account for demo/testing
      this.account = Account.generate();
      console.warn(
        "⚠️  No APTOS_PRIVATE_KEY found. Generated a new account:",
        this.account.accountAddress.toString(),
        "\n   Fund it with APT and ShelbyUSD to enable real uploads."
      );
      this.isConfigured = !!apiKey; // Partially configured if API key exists
    }
  }

  getAccountAddress(): string {
    return this.account.accountAddress.toString();
  }

  /**
   * Stores a JSON interaction as a named blob in Shelby.
   * Blob naming convention: memories/{agent_id}/{timestamp}.json
   */
  async storeMemory(entry: MemoryEntry): Promise<StoreResult> {
    const blobName = `memories/${entry.agent_id}/${entry.interaction.timestamp}.json`;
    const data = JSON.stringify(entry);
    const blobData = Buffer.from(data);

    try {
      // Upload to Shelby using the official SDK API
      await this.client.upload({
        account: this.account,
        blobData,
        blobName,
        // Expire in 30 days
        expirationMicros: (1000 * 60 * 60 * 24 * 30 + Date.now()) * 1000,
      });

      return {
        success: true,
        blobName,
        accountAddress: this.getAccountAddress(),
        timestamp: entry.interaction.timestamp,
      };
    } catch (error: any) {
      console.error("Shelby Upload Error:", error.message || error);
      // If upload fails (e.g. no funds), fall back to simulation
      return {
        success: false,
        blobName,
        accountAddress: this.getAccountAddress(),
        timestamp: entry.interaction.timestamp,
      };
    }
  }

  /**
   * Retrieves a memory entry by account address and blob name.
   * Uses shelbyClient.download() per official SDK docs.
   */
  async getMemory(blobName: string): Promise<MemoryEntry | null> {
    try {
      const blob = await this.client.download({
        account: this.account.accountAddress,
        blobName,
      });

      // Read the stream into a string
      const chunks: Buffer[] = [];
      for await (const chunk of blob.stream) {
        chunks.push(Buffer.from(chunk));
      }
      const text = Buffer.concat(chunks).toString('utf-8');
      return JSON.parse(text);
    } catch (error: any) {
      console.error("Shelby Download Error:", error.message || error);
      return null;
    }
  }

  /**
   * Direct HTTP retrieval via Shelby RPC endpoint (alternative method).
   */
  getDirectUrl(blobName: string): string {
    const addr = this.getAccountAddress();
    return `https://api.testnet.shelby.xyz/shelby/v1/blobs/${addr}/${blobName}`;
  }
}

// Singleton
export const shelbyMemoryService = new ShelbyMemoryService();
