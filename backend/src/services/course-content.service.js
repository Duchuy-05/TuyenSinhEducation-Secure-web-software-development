const { AppError } = require('../utils/app-error');

const BLOCK_NAMES = { text: 'văn bản', video: 'video', image: 'hình ảnh', quiz: 'câu hỏi trắc nghiệm' };

const asText = value => (typeof value === 'string' ? value : '');
// Chỉ nhận link web; bỏ blob:, javascript: và các loại link khác.
const asWebUrl = value => (/^https?:\/\//i.test(asText(value).trim()) ? value.trim() : '');

function blockData(block) {
  const data = block.data || block.content;
  return data && typeof data === 'object' ? data : {};
}

function quizOf(block) {
  const data = blockData(block);
  return {
    question: asText(data.question),
    options: Array.isArray(data.options) ? data.options.map(asText) : [],
    // Trình soạn mặc định chọn đáp án đầu tiên khi giảng viên chưa bấm chọn.
    correctIndex: data.correctIndex ?? 0,
  };
}

function lessonsOf(unit) {
  const lessons = unit.items || unit.lessons;
  return Array.isArray(lessons) ? lessons.filter(lesson => lesson && typeof lesson === 'object') : [];
}

function blocksOf(course, lesson) {
  const blocks = course.blocks && Object.hasOwn(course.blocks, lesson.id) ? course.blocks[lesson.id] : null;
  return Array.isArray(blocks) ? blocks.filter(block => block && typeof block === 'object') : [];
}

function isComplete(block) {
  if (block.type === 'text') return Boolean(asText(blockData(block).content).trim());
  if (block.type === 'video' || block.type === 'image') return Boolean(asWebUrl(blockData(block).url));
  if (block.type !== 'quiz') return false;
  const { question, options, correctIndex } = quizOf(block);
  return Boolean(question.trim()) && options.length >= 2 && options.every(option => option.trim()) &&
    Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex < options.length;
}

// Chặn xuất bản khóa học rỗng hoặc còn khối nội dung làm dở.
function assertPublishable(course) {
  const units = Array.isArray(course.courseData) ? course.courseData : [];
  if (units.some(unit => !unit || typeof unit !== 'object' || Array.isArray(unit))) throw new AppError(400, 'Chương học không hợp lệ');
  const lessons = units.flatMap(lessonsOf);
  if (!lessons.length) throw new AppError(400, 'Khóa học cần có ít nhất một bài học trước khi xuất bản');
  for (const lesson of lessons) {
    const unfinished = blocksOf(course, lesson).find(block => !isComplete(block));
    if (unfinished) {
      throw new AppError(400, `Bài học "${lesson.title}" có khối ${BLOCK_NAMES[unfinished.type] || 'nội dung'} chưa hoàn chỉnh`);
    }
  }
  // Khóa offline và hybrid học tại lớp nên được phép chỉ có dàn bài.
  if ((course.format || 'online') === 'online' && !lessons.some(lesson => blocksOf(course, lesson).length)) {
    throw new AppError(400, 'Khóa học online chưa có nội dung bài học nào');
  }
}

// Nội dung gửi cho học viên: chỉ các trường cần hiển thị, không bao giờ kèm đáp án quiz.
function toLearnerBlocks(blocks) {
  return blocks.filter(block => block && typeof block === 'object' && Object.hasOwn(BLOCK_NAMES, block.type)).map(block => {
    const data = blockData(block);
    let visible;
    if (block.type === 'text') visible = { content: asText(data.content) };
    else if (block.type === 'quiz') { const { question, options } = quizOf(block); visible = { question, options }; }
    else visible = { url: asWebUrl(data.url) };
    return { id: String(block.id), type: block.type, data: visible };
  });
}

module.exports = { assertPublishable, toLearnerBlocks, lessonsOf, blocksOf, quizOf };
