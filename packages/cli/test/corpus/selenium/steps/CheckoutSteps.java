package shop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.openqa.selenium.WebDriver;
import shop.pages.LoginPage;

public class CheckoutSteps {
  WebDriver driver;
  LoginPage loginPage;

  @Given("I am logged in")
  public void loggedIn() { loginPage.open(); }

  // ok
  @Then("I see the welcome message")
  public void welcome() { loginPage.verifyWelcome(); }

  // ok
  @Then("the title is Shop")
  public void titleIsShop() { org.junit.Assert.assertEquals("Shop", driver.getTitle()); }

  // ok
  @Then("the scenario is skipped")
  public void skipped() { throw new RuntimeException("skip"); }

  // expect: selenium-no-assertion
  @Then("I see the cart")
  public void seeCart() { System.out.println(driver.getTitle()); }

  @When("I wait")
  public void waitABit() throws Exception {
    // expect: selenium-thread-sleep
    Thread.sleep(1000);
    // Thread.sleep(2000); commented out: must not be reported
  }
}
