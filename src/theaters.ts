import type { HTTPGetRequestText, HTTPGetRequestJson } from './interface.ts'

export interface Theater {
	code: string
	name: string
	city: string
	area: string
}

export interface Schedule {
	screen: string
	movie: string
	code: string
	timetable: string[]
}

const splitOnce = (source: string, delim: string): [string, string] | null => {
	const index = source.indexOf(delim)
	return index < 0
		? null
		: [source.slice(0, index), source.slice(index + delim.length)]
}

const htmlDecode = (value: string): string =>
	value
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&nbsp;', ' ')
		.replaceAll('&amp;', '&')

const parser = (html: string): Theater[] | null => {
	let rest = splitOnce(html, '<table border="1" class="tbl_exc">')?.[1]
	if (rest == null) return null
	rest = splitOnce(rest, '</table>')?.[0]
	if (rest == null) return null

	rest = splitOnce(rest, '<thead>')?.[1]
	if (rest == null) return null
	const thead = splitOnce(rest, '</thead>')
	if (thead == null) return null
	const headers = Array.from(
		thead[0].matchAll(/<th [^>]*>([^<]+)<\/th>/g),
		v => htmlDecode(v[1]!).trim(),
	)
	rest = thead[1]

	rest = splitOnce(rest, '<tbody>')?.[1]
	if (rest == null) return null
	rest = splitOnce(rest, '</tbody>')?.[0]
	if (rest == null) return null

	const theaters: Theater[] = []
	while (rest != null) {
		rest = splitOnce(rest, '<tr>')?.[1]
		if (rest == null) break

		const tr = splitOnce(rest, '</tr>')
		if (tr == null) return null
		rest = tr[1]

		const tds = tr[0].matchAll(/<td [^>]*>([^<]*)<\/td>/g)
		let index = 0
		const row: Record<string, string> = Object.create(null)
		for (const td of tds) {
			const key = headers[index]
			const value = htmlDecode(td[1]!).trim()
			if (key != null) row[key] = value

			index += 1
		}

		const code = row['영화상영관코드']
		const name = row['영화상영관명']
		const city = row['광역단체']
		const area = row['기초단체']

		if (
			row['영업상태'] === '영업' &&
			row['상설여부'] === '상설' &&
			code != null &&
			name != null &&
			city != null &&
			area != null
		) {
			theaters.push({ code, name, city, area })
		}
	}

	return theaters
}

const theatersURL =
	'https://www.kobis.or.kr/kobis/business/mast/thea/findTheaterInfoListXls.do'

export const getTheaters =
	(request: HTTPGetRequestText) => async (): Promise<Theater[]> => {
		const result = parser(
			await request(theatersURL, {
				sSaleStat: '018201', // 영업중
				sPermYn: 'Y', // 상설
			}),
		)

		if (result == null) throw new Error('parse error')
		return result
	}

const scheduleURL =
	'https://www.kobis.or.kr/kobis/business/mast/thea/findSchedule.do'

export const getSchedule =
	(request: HTTPGetRequestJson) =>
	async (theater: string, yyyymmdd: string): Promise<Schedule[]> => {
		const rawData = await request(scheduleURL, {
			theaCd: theater,
			showDt: yyyymmdd,
		})

		return rawData['schedule'].map(
			({
				scrnNm: screen,
				movieNm: movie,
				movieCd: code,
				showTm: timetable,
			}: any) => ({
				screen,
				movie: movie ?? '',
				code,
				timetable: timetable.split(','),
			}),
		)
	}
