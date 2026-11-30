export const questions = [
  { title: 'Хэзээ, хаана болох вэ?', pattern: /хэзээ|хаана|огноо|байршил|when|where/i, answer: 'Дарханд 2027 оны нэгдүгээр сард зохион байгуулахаар төлөвлөж байна. Яг огноо, танхим баталгаажаагүй.' },
  { title: 'Хакатонд яаж бүртгүүлэх вэ?', pattern: /бүртг|register|sign up/i, answer: 'Бодит бүртгэл одоогоор хаалттай. Нээгдэх үед бүртгэл үүсгэж, имэйлээ баталгаажуулна. Дараа нь чиглэлээ сонгож, шаардлагатай зөвшөөрлөө бүрдүүлнэ.' },
  { title: 'Би ганцаараа оролцож болох уу?', pattern: /ганцаар|solo/i, answer: 'Ганцаар оролцох эсэхийг эцэслээгүй. Нэг баг дөрөв хүртэл гишүүнтэй байна.' },
  { title: 'Багаа яаж бүрдүүлэх вэ?', pattern: /баг|team/i, answer: 'Бүтээгчийн хэсгийн «Баг» цэснээс баг үүсгэж, урилга илгээнэ. Урьсан хүн өөрөө зөвшөөрсний дараа багт орно.' },
  { title: 'Arduino ашиглаж болох уу?', pattern: /arduino|тоног|equipment/i, answer: 'Arduino болон бусад төхөөрөмжөөр бүтээл хийх боломжтой. Эвент дээр ямар тоног төхөөрөмж олгох нь баталгаажаагүй.' },
  { title: 'Ямар бүтээл хийж болох вэ?', pattern: /ямар бүтээл|чиглэл|category|prototype/i, answer: 'Программ, робот, биет загвар, бизнесийн санаа, хүнсний шинэ бүтээгдэхүүн зэрэг бүтээл байж болно. Эцсийн журам нийтлэгдэнэ.' },
  { title: 'Бүтээлээ яаж илгээх вэ?', pattern: /илгээ|submit/i, answer: 'Бүтээгчийн хэсгээс төслөө ноорог болгон хадгалж, асуудал, шийдэл, нотолгоогоо бичнэ. Дараа нь хугацаанаас өмнө «Илгээх» товчийг дарна.' },
] as const;

export const localAnswer = (question: string) => questions.find(({ pattern }) => pattern.test(question))?.answer;
export const fallback = 'Энэ асуултын баталгаатай хариулт одоогоор алга. Түгээмэл асуултууд эсвэл зохион байгуулагчийн мэдэгдлийг үзээрэй.';

export function publicTopic(question: string) {
  if (/жишээ|example|ideas?/i.test(question) && /прототип|бүтээл|prototype|project|innovation/i.test(question)) return 'Suggest two simple project examples for the approved categories.';
  if (/санаа|зөвлөгөө|tips/i.test(question) && /эхл|begin|first/i.test(question)) return 'Give two general tips for a first-time hackathon participant.';
  return null;
}
