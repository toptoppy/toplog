package com.app.api.routing.console

import com.app.api.dto.AiTestResponseDto
import com.app.api.dto.TestAiRequest
import com.app.service.AiService
import com.app.service.AiProviderException
import com.app.service.WritingFeedbackRequest
import com.app.service.WritingProfile
import com.app.service.WritingSourcesRequest
import com.app.service.WritingStyleService
import com.app.infrastructure.security.UserPrincipal
import io.ktor.client.plugins.HttpRequestTimeoutException
import io.ktor.http.*
import io.ktor.server.auth.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import kotlinx.coroutines.CancellationException

fun Route.consoleAiRoutes(aiService: AiService, supportedLanguages: List<String>) {
    val writingStyle = WritingStyleService(aiService)
    route("/ai") {
        get("/status") {
            val blogId = call.parameters["blogId"]!!.toLong()
            call.respond(HttpStatusCode.OK, aiService.getStatus(blogId))
        }

        post("/test") {
            val blogId = call.parameters["blogId"]!!.toLong()
            val request = try {
                call.receive<TestAiRequest>()
            } catch (err: CancellationException) {
                throw err
            } catch (_: Exception) {
                TestAiRequest()
            }

            try {
                val result = aiService.testConnection(
                    blogId = blogId,
                    overrideKey = request.apiKey,
                    overrideBaseUrl = request.baseUrl,
                    overrideModel = request.model
                )
                call.respond(HttpStatusCode.OK, result)
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                val status = aiService.getStatus(blogId)
                call.respond(
                    HttpStatusCode.OK,
                    AiTestResponseDto(
                        success = false,
                        provider = status.provider,
                        model = request.model ?: status.model,
                        error = when (err) {
                            is HttpRequestTimeoutException -> "Connection timed out. Check the endpoint and try again"
                            is AiProviderException -> err.message
                            else -> "Couldn’t connect. Check the API base URL and credentials"
                        }
                    )
                )
            }
        }

        route("/writing-style/{language}") {
            fun RoutingCall.language(): String = parameters["language"].orEmpty().trim().lowercase().also {
                require(it in supportedLanguages) { "Unsupported writing profile language." }
            }
            fun RoutingCall.blogId(): Long = parameters["blogId"]!!.toLong()
            fun RoutingCall.authorId(): Long = principal<UserPrincipal>()!!.userId

            get {
                call.respond(writingStyle.state(call.blogId(), call.authorId(), call.language()))
            }
            post("/generate") {
                val request = call.receive<WritingSourcesRequest>()
                call.respond(writingStyle.generate(call.blogId(), call.authorId(), call.language(), request.postIds))
            }
            put {
                writingStyle.save(call.blogId(), call.authorId(), call.language(), call.receive<WritingProfile>())
                call.respond(HttpStatusCode.NoContent)
            }
            delete {
                writingStyle.clear(call.blogId(), call.authorId(), call.language())
                call.respond(HttpStatusCode.NoContent)
            }
            post("/review") {
                call.respond(writingStyle.review(call.blogId(), call.authorId(), call.language(), call.receive<WritingFeedbackRequest>()))
            }
        }
    }
}
