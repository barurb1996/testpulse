import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSeleniumJava } from '../../src/parsers/selenium-java.js'
import { parseJava } from '../../src/parsers/java-model.js'

const rules = (src: string) => parseSeleniumJava(src, 'T.java').map(i => `${i.rule}@${i.line}`)

const HEAD = `import org.openqa.selenium.WebDriver;\nimport org.testng.annotations.Test;\n`

test('java model: braces and keywords inside comments and strings do not confuse method bodies', () => {
  const f = parseJava(`class A {
  @Test public void a() { String s = "}"; // } assertTrue(x)
    /* } */ foo(); }
  @Test public void b() { assertTrue(x); }
}`)
  assert.deepEqual(f.methods.map(m => m.name), ['a', 'b'])
  assert.ok(!/assertTrue/.test(f.methods[0].body))
  assert.ok(/assertTrue/.test(f.methods[1].body))
})

test('no-assertion: flagged without assert, silent with assert / wait.until / verifyX / expected exception', () => {
  const src = `${HEAD}class T {
  @Test public void noAssert() { driver.get("x"); driver.findElement(By.id("a")).click(); }
  @Test public void asserts() { assertEquals(driver.getTitle(), "x"); }
  @Test public void waits() { wait.until(ExpectedConditions.alertIsPresent()); }
  @Test public void helper() { loginPage.verifyWelcome(); }
  @Test(expectedExceptions = NoSuchElementException.class) public void throwsOnPurpose() { driver.findElement(By.id("z")); }
  @Test(enabled = false) public void off() { driver.get("x"); }
  @Disabled @Test public void disabled() { driver.get("x"); }
}`
  const r = rules(src).filter(x => x.startsWith('selenium-no-assertion'))
  assert.equal(r.length, 1)
  assert.match(r[0], /@4$/)
})

test('no-assertion: page-object-only test is flagged with the softer message', () => {
  const src = `${HEAD}class T { @Test public void flow() { loginPage.open(); loginPage.submit(); } }`
  const [issue] = parseSeleniumJava(src, 'T.java')
  assert.match(issue.message, /page objects/)
})

test('Cucumber @Then step without assertion is flagged; with assertion it is not', () => {
  const src = `import io.cucumber.java.en.Then;
import org.openqa.selenium.WebDriver;
class S {
  @Then("I see it") public void seeIt() { System.out.println(driver.getTitle()); }
  @Then("title is x") public void titleIsX() { assertEquals(driver.getTitle(), "x"); }
}`
  const r = rules(src).filter(x => x.startsWith('selenium-no-assertion'))
  assert.equal(r.length, 1)
})

test('thread-sleep: flagged in page objects, ignored in comments and strings', () => {
  const src = `import org.openqa.selenium.WebDriver;
class P {
  void a() throws Exception { Thread.sleep(2000); }
  // Thread.sleep(1000);
  String s = "Thread.sleep(5)";
  /* Thread.sleep(9) */
}`
  assert.deepEqual(rules(src).filter(x => x.startsWith('selenium-thread-sleep')), ['selenium-thread-sleep@3'])
})

test('empty catch, tautology and implicit+explicit wait', () => {
  const src = `${HEAD}class T {
  void setup() { driver.manage().timeouts().implicitlyWait(Duration.ofSeconds(5)); new WebDriverWait(driver, Duration.ofSeconds(5)); }
  @Test public void t() { try { driver.get("x"); } catch (Exception e) { } assertTrue(true); assertEquals(a, a); assertEquals("a", "b"); }
}`
  const r = rules(src)
  for (const id of ['selenium-empty-catch', 'selenium-implicit-plus-explicit-wait']) assert.ok(r.some(x => x.startsWith(id)), id)
  assert.equal(r.filter(x => x.startsWith('selenium-tautological-assertion')).length, 2)
})

test('plain JUnit unit tests without any Selenium or page-object call are out of scope', () => {
  const src = `import org.junit.jupiter.api.Test;\nclass U { @Test void adds() { calc.add(1, 2); } }`
  assert.deepEqual(rules(src), [])
})

test('empty catch with an explanatory comment is deliberate, a bare one is flagged', () => {
  const src = `import org.openqa.selenium.WebDriver;
class P {
  void a() { try { x(); } catch (Exception e) { // Ignore: window may already be closed
  } }
  void b() { try { x(); } catch (Exception e) { } }
}`
  assert.deepEqual(rules(src).filter(x => x.startsWith('selenium-empty-catch')), ['selenium-empty-catch@5'])
})

test('Then step that throws on purpose or is empty is not reported as missing an assertion', () => {
  const src = `import io.cucumber.java.en.Then;
import org.openqa.selenium.WebDriver;
class S {
  @Then("skip") public void skip() { throw new TestAbortedException("skip"); }
  @Then("stub") public void stub() { }
}`
  assert.deepEqual(rules(src).filter(x => x.startsWith('selenium-no-assertion')), [])
})

test('"does not throw" smoke tests and catch variables named ignore are deliberate', () => {
  const src = `${HEAD}class T {
  @Test public void shouldNotChokeOnNull() { convert(null); }
  @Test public void reallyNoAssert() { convert(null); }
  void c() { try { x(); } catch (IOException ignore) { } }
}`
  assert.deepEqual(rules(src), ['selenium-no-assertion@5'])
})

import fs from 'fs'
import os from 'os'
import path from 'path'
import { analyzeDirectory } from '../../src/analyzer.js'

async function project(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-sel-'))
  try {
    for (const [name, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
      fs.writeFileSync(path.join(dir, name), body)
    }
    const out = await analyzeDirectory(dir, { skipIgnores: true })
    return out.results.flatMap(r => r.issues.filter(i => i.rule === 'selenium-no-assertion').map(i => `${path.basename(r.file)}:${i.line}:${i.message}`))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

const LOGIN_PAGE = (body: string) => `import org.openqa.selenium.WebDriver;
public class LoginPage {
  WebDriver driver;
  public void open() { driver.get("x"); }
${body}
}`
const TEST = (call: string) => `import org.testng.annotations.Test;
import org.openqa.selenium.WebDriver;
public class LoginTest {
  LoginPage loginPage;
  @Test public void logsIn() { ${call} }
}`

test('cross-file: page object method that asserts satisfies the test, directly or through another page method', async () => {
  const direct = await project({
    'LoginPage.java': LOGIN_PAGE('  public void verifyWelcome() { assertEquals(driver.getTitle(), "Welcome"); }'),
    'LoginTest.java': TEST('loginPage.open(); loginPage.verifyWelcome();')
  })
  assert.deepEqual(direct, [])
  const transitive = await project({
    'LoginPage.java': LOGIN_PAGE('  public void verifyWelcome() { checkTitle(); }\n  void checkTitle() { assertEquals(driver.getTitle(), "Welcome"); }'),
    'LoginTest.java': TEST('loginPage.open(); loginPage.verifyWelcome();')
  })
  assert.deepEqual(transitive, [])
})

test('cross-file: a verifyX() page method that does not assert is reported, with the methods named', async () => {
  const r = await project({
    'LoginPage.java': LOGIN_PAGE('  public void verifyWelcome() { driver.getTitle(); }'),
    'LoginTest.java': TEST('loginPage.open(); loginPage.verifyWelcome();')
  })
  assert.equal(r.length, 1)
  assert.match(r[0], /none of the project methods it calls \(loginPage\.open\(\), loginPage\.verifyWelcome\(\)\)/)
})

test('cross-file: methods defined outside the scanned sources keep the name-based trust', async () => {
  const r = await project({ 'LoginTest.java': TEST('loginPage.verifyWelcome();') })
  assert.deepEqual(r, [])
})
