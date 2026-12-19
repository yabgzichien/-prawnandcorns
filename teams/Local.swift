import Foundation
import FoundationModels

@Generable
struct Turn {
    @Guide(description: "ID of the message being answered, from the supplied choices")
    var reply: Int
    @Guide(description: "Your concise contribution in plain text, in the user's language. No speaker prefix.")
    var text: String
    @Guide(description: "One other teammate to ask for input, exact handle without @, or NONE if finished")
    var mention: String
}

struct Input: Decodable { let instructions: String; let prompt: String }

@main struct Local {
    static func main() async {
        do {
            guard SystemLanguageModel.default.availability == .available else { exit(2) }
            if CommandLine.arguments.contains("--check") { return }
            let data = FileHandle.standardInput.readDataToEndOfFile()
            let input = try JSONDecoder().decode(Input.self, from: data)
            let session = LanguageModelSession(instructions: input.instructions)
            let response = try await session.respond(to: input.prompt, generating: Turn.self)
            print(response.rawContent.jsonString)
        } catch {
            FileHandle.standardError.write(Data(String(describing: type(of: error)).utf8))
            exit(1)
        }
    }
}
