function sampleNumbers(count, max, min = 1) {
 const pool = Array.from({length: max - min + 1}, (_, i) => i + min)
 return Array.from({length: count}, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
}

function generatePick({count, max, lines = 1, digits, groups, extra}) {
 if (digits) {
   let result
   if (groups) {
     const values = sampleNumbers(groups.length, 9, 0)
     const pool = groups.flatMap((size, i) => Array(size).fill(values[i]))
     result = sampleNumbers(digits, digits, 1).map(i => pool[i - 1])
   } else {
     result = Array.from({length: digits}, () => Math.floor(Math.random() * 10))
   }
   return [result.join('')]
 }
 return Array.from({length: lines}, () => {
   const numbers = sampleNumbers(count, max).sort((a, b) => a - b).join(', ')
   return extra ? numbers + ' · Grand Number ' + sampleNumbers(1, extra)[0] : numbers
 })
}
