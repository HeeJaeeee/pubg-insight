/** English translation of terms.ts; keep every clause in sync without changing policy. */
import { MEMBERSHIP_MIN_AGE, TERMS_EFFECTIVE_DATE, TERMS_VERSION } from "@/legal/versions";
import type { LegalDocumentModel } from "@/v2/legal/document";
import type { LegalOperator } from "@/v2/legal/operator";

export function termsOfServiceEnglish(op: LegalOperator): LegalDocumentModel {
  const [year, month, day] = TERMS_EFFECTIVE_DATE.match(/\d+/g)!.map(Number);
  const effectiveDate = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year!, month! - 1, day!)));
  return {
    kind: "terms",
    title: "Terms of Service",
    lead: `These Terms set out the conditions and procedures for using PUBG Insight (the "Service") provided by ${op.name} (the "Operator"), and the rights and obligations of the Operator and users.`,
    version: TERMS_VERSION,
    effectiveDate,
    sections: [
      {
        id: "t1",
        title: "Article 1 (Purpose)",
        blocks: [{ kind: "p", text: "These Terms establish the rights, obligations, responsibilities, and other necessary matters between the Operator and users when users use the Service." }],
      },
      {
        id: "t2",
        title: "Article 2 (Definitions)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            '"Service" means the PUBG Insight website and its features that search, analyze, and display public match data for PUBG: BATTLEGROUNDS.',
            '"User" means a member or non-member who uses the Service under these Terms.',
            '"Member" means a user who has agreed to these Terms and created an account.',
            '"Account" means access created through email or social login (Google, Discord, or Kakao) to identify members and use member features.',
          ],
        }],
      },
      {
        id: "t3",
        title: "Article 3 (Publication and amendment of the Terms)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "The Operator publishes these Terms through a link at the bottom of every Service screen so that users can easily find them.",
            "The Operator may amend these Terms to the extent permitted by applicable laws.",
            "Amendments and their effective date are announced on the Service at least 7 days before they take effect. Important changes or changes unfavorable to users are announced at least 30 days in advance, and members are individually notified by their registered email or a notice screen at login.",
            "Members who do not agree to amended Terms may delete their account. When members log in again after amended Terms take effect, the Operator obtains their agreement, and member features may be restricted until they agree.",
          ],
        }],
      },
      {
        id: "t4",
        title: "Article 4 (Service features)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "Using data from the official PUBG developer API provided by KRAFTON, the Service offers player statistics, match records, weapon and attachment analysis, combat analysis and 2D replays, leaderboards, and player comparisons.",
            "Members can also use favorites, recent searches, a default player, and saved comparisons.",
            "The Service is provided free of charge, and the Operator does not charge users.",
          ],
        }],
      },
      {
        id: "t5",
        title: "Article 5 (Unofficial Service notice)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "The Service is an unofficial fan service for PUBG: BATTLEGROUNDS players and is not affiliated with, sponsored, endorsed, or approved by KRAFTON, Inc., PUBG Corporation, or their affiliates. The Operator does not present the Service as official.",
            '"PUBG" in the Service name is used only to identify the game covered by the Service. The Service does not use the PUBG logo or variations of it. The Service logo, screen design, and analysis methods are created by the Operator.',
            "PUBG, PLAYERUNKNOWN'S BATTLEGROUNDS and all related logos are trademarks of PUBG Corporation or its affiliates.",
            "Copyright and trademark rights to game assets, including game names, images, and icons, belong to KRAFTON or its affiliates. The Service uses data received through an API key issued under the PUBG developer terms and assets published for developers within the scope permitted by those terms and KRAFTON's content creation guidelines.",
            "Other trademarks, including Steam, PlayStation, Xbox, Google, Discord, and Kakao, belong to their respective owners. The Service displays them only to identify platforms and login methods.",
            "If a rights holder objects to the Service's use of an asset, the Operator stops displaying or modifies that asset as soon as the objection is confirmed. Objections can be sent to the Operator's contact details in the Privacy Policy.",
            "Match data follows the coverage and update schedule of the PUBG API, and analysis results are estimates for reference. The Operator cannot guarantee the accuracy of the official data itself.",
          ],
        }],
      },
      {
        id: "t6",
        title: "Article 6 (Membership registration)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            `People aged ${MEMBERSHIP_MIN_AGE} or older become members by agreeing to these Terms and completing email verification or social login. People under ${MEMBERSHIP_MIN_AGE} cannot register.`,
            "The Operator may refuse registration or terminate the Service agreement afterward if a person uses another person's information, has previously been restricted for violating these Terms, or is under 14.",
            "Personal information processing is governed by the separately published Privacy Policy.",
          ],
        }],
      },
      {
        id: "t7",
        title: "Article 7 (Account management)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "Members must manage their own account and password and must not allow third parties to use them.",
            "If members discover account theft or unauthorized use, they must immediately change their password and notify the Operator. The Operator provides features to check and disconnect logged-in devices and enable two-factor authentication in [My Account].",
          ],
        }],
      },
      {
        id: "t8",
        title: "Article 8 (User obligations)",
        blocks: [
          { kind: "p", text: "Users must not engage in the following activities." },
          {
            kind: "list",
            ordered: true,
            items: [
              "Sending excessive requests to the Service or collecting data in bulk using automated tools (bots, crawlers, scripts, etc.)",
              "Bypassing or disabling security measures such as request limits, security checks, or authentication",
              "Stealing another person's account or personal information",
              "Interfering with Service operations or causing server or network failures",
              "Misrepresenting the Service as an official service of KRAFTON or the Operator",
              "Violating applicable laws or these Terms",
            ],
          },
        ],
      },
      {
        id: "t9",
        title: "Article 9 (Changes and interruptions to the Service)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "The Operator may change parts of the Service to improve it or address PUBG API policy changes, among other reasons. Important changes are announced in advance.",
            "The Service may be temporarily suspended for unavoidable reasons such as equipment maintenance or failures, PUBG API interruptions or restrictions, or natural disasters. Planned interruptions are announced in advance.",
            "If the Operator ends the Service, notice is given at least 30 days before the end date. Member information is destroyed according to the Privacy Policy when the Service ends.",
          ],
        }],
      },
      {
        id: "t10",
        title: "Article 10 (Usage restrictions and termination)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "Members may delete their account at any time through [My Account], and the Operator processes the deletion immediately.",
            "If a user violates Article 8, the Operator may block requests, restrict features, or terminate the Service agreement depending on the severity of the violation. Except for urgent security threats, the Operator explains the reason in advance and provides an opportunity to respond.",
            "Users may object to usage restrictions through the Operator's contact details in the Privacy Policy. The Operator informs them of the review result.",
          ],
        }],
      },
      {
        id: "t11",
        title: "Article 11 (Intellectual property rights)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "Rights to the Service's screen layout, analysis methods, and software belong to the Operator. Rights to game assets belong to KRAFTON.",
            "Users must not reproduce, distribute, or sell Service screens or data beyond viewing them for personal, non-commercial purposes. Personal sharing (links or screenshots) with attribution is permitted.",
          ],
        }],
      },
      {
        id: "t12",
        title: "Article 12 (Limitation of liability)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "Given that the Service is provided free of charge, the Operator is not liable for losses caused by PUBG API errors, delays, or interruptions, or by circumstances attributable to the user.",
            "However, notwithstanding this Article, the Operator remains liable for losses caused to users by the Operator's intent or gross negligence and where liability is recognized by law.",
          ],
        }],
      },
      {
        id: "t13",
        title: "Article 13 (Governing law and dispute resolution)",
        blocks: [{
          kind: "list",
          ordered: true,
          items: [
            "These Terms are interpreted under the laws of the Republic of Korea.",
            "The Operator and users seek to resolve disputes through good-faith consultation. If consultation fails and litigation is initiated, the dispute is resolved by the court with jurisdiction under the Civil Procedure Act.",
          ],
        }],
      },
      {
        id: "t14",
        title: "Supplementary provision",
        blocks: [{ kind: "p", text: `These Terms take effect on ${effectiveDate}.` }],
      },
    ],
  };
}
