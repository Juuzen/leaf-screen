/** Text of the rules: line breaks as written, and **bold**. Nothing else is markup. */
export function StudyText({ text }: { text: string }) {
  return (
    <p className="whitespace-pre-line">
      {text.split('**').map((piece, index) =>
        // The pieces between two marks are the odd ones.
        index % 2 === 1 ? <strong key={index}>{piece}</strong> : piece,
      )}
    </p>
  )
}
