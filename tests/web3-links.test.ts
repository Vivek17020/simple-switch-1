import { describe, it, expect } from "bun:test";
import { web3HubForSlug, isWeb3Slug, rewriteWeb3Links, resolveWeb3Link } from "../src/lib/web3-links";

const index = new Map([["mastering-ethersjs-calling-smart-contracts-in-web3", "web3-development"]]);

describe("web3 links", () => {
  it("missing smart contract slug falls back to the smart-contracts hub", () => {
    expect(web3HubForSlug("what-are-smart-contracts")).toBe("/web3forindia/smart-contracts");
  });
  it("missing nft slug falls back to the nfts hub", () => {
    expect(web3HubForSlug("what-are-nfts-non-fungible-tokens")).toBe("/web3forindia/nfts");
  });
  it("unknown web3 slug falls back to blockchain-basics", () => {
    expect(web3HubForSlug("what-is-polkadot")).toBe("/web3forindia/blockchain-basics");
  });
  it("published web3 article gets its canonical web3 url", () => {
    expect(resolveWeb3Link("/article/mastering-ethersjs-calling-smart-contracts-in-web3", index))
      .toBe("/web3forindia/web3-development/mastering-ethersjs-calling-smart-contracts-in-web3");
  });
  it("published non-web3 article link is left unchanged", () => {
    expect(resolveWeb3Link("/article/ssc-gd-salary", index, new Set(["ssc-gd-salary"]))).toBeNull();
  });
  it("placeholder link becomes a hub link", () => {
    const r = rewriteWeb3Links('<a href="[INTERNAL_LINK:what-is-ethereum]">Ethereum</a>', index);
    expect(r.html).toBe('<a href="/web3forindia/blockchain-basics">Ethereum</a>');
  });
  it("external links are never touched", () => {
    expect(rewriteWeb3Links('<a href="https://ethereum.org">x</a>', index).changed).toBe(0);
  });
  it("detects web3 slugs but not exam slugs", () => {
    expect(isWeb3Slug("what-is-ethereum")).toBe(true);
    expect(isWeb3Slug("ssc-gd-salary-pay-scale")).toBe(false);
  });
});
